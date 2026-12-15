import { NextRequest, NextResponse } from "next/server";
import {
  finalizeDirectSvgToInkscape,
  vectorizeImageToInkscape,
} from "@/lib/inkscape-vectorizer";
import {
  generateDirectSvgViaGemini,
  generateDirectSvgViaOpenAICompat,
  generateImageViaAiHorde,
  generateImageViaCloudflare,
  generateImageViaGeminiFlash,
  generateViaNanoBanana3,
} from "@/lib/providers-server";
import {
  DEFAULT_TRACE_SETTINGS,
  type FocusMode,
  type TraceSettings,
} from "@/lib/vector-types";

export const maxDuration = 60;

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function parseUploadedImage(imageBase64: string, fallbackMime = "image/png") {
  const dataUrlMatch = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  const mime = (dataUrlMatch ? dataUrlMatch[1] : fallbackMime).toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(mime)) {
    throw new Error(`Unsupported image format (${mime}). Use PNG, JPG, WebP, or GIF.`);
  }
  const b64 = dataUrlMatch ? dataUrlMatch[2] : imageBase64.replace(/^data:[^;]+;base64,/, "");
  const buffer = Buffer.from(b64, "base64");
  if (!buffer.length) {
    throw new Error("Uploaded image data was empty.");
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("Image exceeds the 10MB size limit.");
  }
  return { buffer, mime };
}

function buildTitleFromPrompt(prompt: string, fallback = "Vector Project"): string {
  const clean = prompt.replace(/[^\w\s-]/g, " ").trim();
  if (!clean) return fallback;
  return clean
    .split(/\s+/)
    .slice(0, 5)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ")
    .slice(0, 80);
}

async function svgToPngDataUrlFallback(svg: string): Promise<string | undefined> {
  // For direct SVG engines in Atlas batch mode, return an inline base64 SVG data URL so <img> renders crisply
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf-8").toString("base64")}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const prompt: string = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const negativePrompt: string =
      typeof body.negativePrompt === "string" ? body.negativePrompt.trim() : "";
    const focusMode: FocusMode = body.focusMode === "game-asset" ? "game-asset" : "vector";
    const modelId: string = typeof body.modelId === "string" ? body.modelId : "gemini-4-hydrogen";
    const aspectRatio: string = typeof body.aspectRatio === "string" ? body.aspectRatio : "1:1";
    const transparentBg: boolean = body.transparentBg !== false;
    const nativeSvgLayering: boolean = Boolean(body.nativeSvgLayering);
    const styleBias: string = typeof body.styleBias === "string" ? body.styleBias.trim() : "";
    const targetSize: number = Math.max(128, Math.min(1024, Number(body.targetSize) || 512));
    const skipVectorize: boolean = Boolean(body.skipVectorize);

    const referenceImageBase64: string | undefined =
      typeof body.referenceImageBase64 === "string" && body.referenceImageBase64.length > 0
        ? body.referenceImageBase64
        : undefined;
    const denoisingStrength: number =
      typeof body.denoisingStrength === "number" ? body.denoisingStrength : 0.62;

    const traceSettings: TraceSettings = {
      ...DEFAULT_TRACE_SETTINGS,
      ...(body.traceSettings || {}),
      removeBackground:
        body.traceSettings?.removeBackground !== undefined
          ? Boolean(body.traceSettings.removeBackground)
          : transparentBg,
    };

    const rawUpload: string | undefined =
      typeof body.imageBase64 === "string" && body.imageBase64.length > 0
        ? body.imageBase64
        : undefined;

    if (!prompt && !rawUpload) {
      return NextResponse.json(
        { error: "Enter a prompt or drop a raster image to trace." },
        { status: 400 }
      );
    }

    const effectivePrompt =
      styleBias && styleBias !== "none" ? `${prompt}, ${styleBias}` : prompt;

    const title = buildTitleFromPrompt(
      prompt || (rawUpload ? "Traced Raster Asset" : "Vector Project")
    );

    // 1. DIRECT IMAGE UPLOAD -> INKSCAPE SVG
    if (rawUpload) {
      const { buffer, mime } = parseUploadedImage(rawUpload, body.imageMimeType);
      const vector = vectorizeImageToInkscape(buffer, {
        targetSize,
        title,
        traceSettings,
      });

      return NextResponse.json({
        title,
        focusMode,
        modelId: "upload-trace",
        modelName: "Direct Upload Vectorizer",
        aspectRatio,
        pipeline: "Raster Upload → Inkscape SVG",
        svg: vector.inkscapeSvg,
        plainSvg: vector.plainSvg,
        sourceImageUrl: `data:${mime};base64,${buffer.toString("base64")}`,
        palette: vector.palette,
        layers: vector.layers,
        stats: vector.stats,
        traceSettings,
      });
    }

    // 2. NATIVE SVG LAYERING / TRANSPARENT CUTOUT (Nano Banana 3)
    if (modelId === "gemini-nano-banana-3") {
      try {
        const res = await generateViaNanoBanana3({
          prompt: effectivePrompt,
          negativePrompt,
          aspectRatio,
          transparentBg,
          nativeSvgLayering,
          referenceImageBase64,
        });

        if (res.svgText) {
          const vector = finalizeDirectSvgToInkscape(
            res.svgText,
            title,
            traceSettings.svgoPrecision
          );
          return NextResponse.json({
            title,
            focusMode,
            modelId,
            modelName: res.modelUsed,
            aspectRatio,
            pipeline: "Nano Banana 3 → Native Layered SVG",
            svg: vector.inkscapeSvg,
            plainSvg: vector.plainSvg,
            sourceImageUrl: res.imageDataUrl || (await svgToPngDataUrlFallback(vector.plainSvg)),
            palette: vector.palette,
            layers: vector.layers,
            stats: vector.stats,
            traceSettings,
          });
        }

        if (!res.imageBuffer) {
          throw new Error("Nano Banana 3 did not return image data.");
        }

        if (skipVectorize) {
          return NextResponse.json({
            title,
            focusMode,
            modelId,
            modelName: res.modelUsed,
            aspectRatio,
            pipeline: "Nano Banana 3 → Raster Frame",
            sourceImageUrl: res.imageDataUrl,
          });
        }

        const vector = vectorizeImageToInkscape(res.imageBuffer, {
          targetSize,
          title,
          traceSettings,
        });

        return NextResponse.json({
          title,
          focusMode,
          modelId,
          modelName: res.modelUsed,
          aspectRatio,
          pipeline: "Nano Banana 3 → Inkscape SVG",
          svg: vector.inkscapeSvg,
          plainSvg: vector.plainSvg,
          sourceImageUrl: res.imageDataUrl,
          palette: vector.palette,
          layers: vector.layers,
          stats: vector.stats,
          traceSettings,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        const hint =
          msg.includes("403") || msg.includes("PERMISSION") || msg.includes("quota") || msg.includes("billing")
            ? " (Nano Banana 3 requires a billed Gemini API key. Try Gemini 4 Hydrogen, AI Horde, or Upload Trace.)"
            : "";
        return NextResponse.json({ error: `${msg}${hint}` }, { status: 400 });
      }
    }

    // 3. TEXT -> IMAGE -> INKSCAPE SVG (Gemini Flash Image, Cloudflare, AI Horde)
    if (
      modelId === "gemini-3.1-flash-lite-image" ||
      modelId === "ai-horde-sdxl" ||
      modelId === "cloudflare-flux-schnell" ||
      modelId === "cloudflare-sdxl-lightning"
    ) {
      let imageResult: { imageBuffer: Buffer; imageDataUrl: string; modelUsed: string };

      if (modelId === "gemini-3.1-flash-lite-image") {
        imageResult = await generateImageViaGeminiFlash({
          prompt: effectivePrompt,
          negativePrompt,
          aspectRatio,
          referenceImageBase64,
        });
      } else if (modelId === "cloudflare-flux-schnell" || modelId === "cloudflare-sdxl-lightning") {
        imageResult = await generateImageViaCloudflare({
          modelId,
          prompt: effectivePrompt,
          negativePrompt,
          aspectRatio,
        });
      } else {
        imageResult = await generateImageViaAiHorde({
          prompt: effectivePrompt,
          negativePrompt,
          aspectRatio,
          referenceImageBase64,
          denoisingStrength,
        });
      }

      if (skipVectorize) {
        return NextResponse.json({
          title,
          focusMode,
          modelId,
          modelName: imageResult.modelUsed,
          aspectRatio,
          pipeline: "Text → Raster Frame",
          sourceImageUrl: imageResult.imageDataUrl,
        });
      }

      const vector = vectorizeImageToInkscape(imageResult.imageBuffer, {
        targetSize,
        title,
        traceSettings,
      });

      return NextResponse.json({
        title,
        focusMode,
        modelId,
        modelName: imageResult.modelUsed,
        aspectRatio,
        pipeline: "Text → Raster → Inkscape SVG",
        svg: vector.inkscapeSvg,
        plainSvg: vector.plainSvg,
        sourceImageUrl: imageResult.imageDataUrl,
        palette: vector.palette,
        layers: vector.layers,
        stats: vector.stats,
        traceSettings,
      });
    }

    // 4. DIRECT SEMANTIC SVG SYNTHESIS (Gemini Hydrogen / Flash Lite / Neon / OpenRouter / Custom LLM)
    let directResult: { rawSvg: string; modelUsed: string };

    if (modelId === "openrouter-svg-coder") {
      const apiKey = process.env.OPENROUTER_API_KEY;
      if (!apiKey) {
        return NextResponse.json(
          { error: "OPENROUTER_API_KEY is not configured in server environment." },
          { status: 400 }
        );
      }
      directResult = await generateDirectSvgViaOpenAICompat({
        endpointUrl: "https://openrouter.ai/api/v1/chat/completions",
        apiKey,
        modelName: process.env.OPENROUTER_MODEL || "qwen/qwen-2.5-coder-32b-instruct:free",
        prompt: effectivePrompt,
        negativePrompt,
        focusMode,
        aspectRatio,
        transparentBg,
        extraHeaders: {
          "HTTP-Referer": process.env.APP_URL || "http://localhost:3000",
          "X-Title": "Graphite Vector Studio",
        },
      });
    } else if (modelId === "custom-openai-compatible") {
      const baseUrl = process.env.CUSTOM_LLM_BASE_URL;
      if (!baseUrl) {
        return NextResponse.json(
          { error: "CUSTOM_LLM_BASE_URL is not configured in server environment." },
          { status: 400 }
        );
      }
      directResult = await generateDirectSvgViaOpenAICompat({
        endpointUrl: baseUrl,
        apiKey: process.env.CUSTOM_LLM_API_KEY,
        modelName: process.env.CUSTOM_LLM_MODEL || "gpt-4o-mini",
        prompt: effectivePrompt,
        negativePrompt,
        focusMode,
        aspectRatio,
        transparentBg,
      });
    } else {
      const geminiModel =
        modelId === "gemini-3.5-flash-lite" || modelId === "gemini-4-neon"
          ? modelId
          : "gemini-4-hydrogen";

      directResult = await generateDirectSvgViaGemini({
        modelId: geminiModel,
        prompt: effectivePrompt,
        negativePrompt,
        focusMode,
        aspectRatio,
        transparentBg,
      });
    }

    const vector = finalizeDirectSvgToInkscape(
      directResult.rawSvg,
      title,
      traceSettings.svgoPrecision
    );

    return NextResponse.json({
      title,
      focusMode,
      modelId,
      modelName: directResult.modelUsed,
      aspectRatio,
      pipeline: "Direct Semantic Inkscape SVG",
      svg: vector.inkscapeSvg,
      plainSvg: vector.plainSvg,
      sourceImageUrl: await svgToPngDataUrlFallback(vector.plainSvg),
      palette: vector.palette,
      layers: vector.layers,
      stats: vector.stats,
      traceSettings,
    });
  } catch (error: unknown) {
    console.error("Generation error:", error);
    const message = error instanceof Error ? error.message : "Vector generation failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
