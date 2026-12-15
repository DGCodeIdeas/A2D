import { Background, ImageTask, ThinkingLevel } from "@google/genai";
import { ai, getGenAIBeta } from "@/lib/gemini";
import { BASE_MODEL_CATALOG } from "@/lib/models";
import type { AIProviderOption, FocusMode } from "@/lib/vector-types";

export function getServerProviderStatuses(): AIProviderOption[] {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY");
  const hasCloudflare = Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN);
  const hasOpenRouter = Boolean(process.env.OPENROUTER_API_KEY);
  const hasCustom = Boolean(process.env.CUSTOM_LLM_BASE_URL);

  return BASE_MODEL_CATALOG.map((m) => {
    if (m.category === "gemini-free" || m.category === "gemini-paid") {
      return {
        ...m,
        available: hasGemini,
        unavailableReason: hasGemini ? undefined : "GEMINI_API_KEY not configured on server.",
      };
    }
    if (m.category === "community-free") {
      return {
        ...m,
        available: true,
      };
    }
    if (m.id.startsWith("cloudflare-")) {
      return {
        ...m,
        available: hasCloudflare,
        unavailableReason: hasCloudflare
          ? undefined
          : "Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in server environment.",
      };
    }
    if (m.id === "openrouter-svg-coder") {
      return {
        ...m,
        available: hasOpenRouter,
        unavailableReason: hasOpenRouter
          ? undefined
          : "Set OPENROUTER_API_KEY in server environment.",
      };
    }
    if (m.id === "custom-openai-compatible") {
      return {
        ...m,
        available: hasCustom,
        unavailableReason: hasCustom
          ? undefined
          : "Set CUSTOM_LLM_BASE_URL in server environment.",
      };
    }
    return { ...m, available: false };
  });
}

export function dimensionsForAspectRatio(aspectRatio: string, base: number = 512): { width: number; height: number } {
  const map: Record<string, [number, number]> = {
    "1:1": [base, base],
    "16:9": [Math.round(base * 1.25), Math.round((base * 1.25 * 9) / 16)],
    "9:16": [Math.round((base * 1.25 * 9) / 16), Math.round(base * 1.25)],
    "4:3": [base, Math.round((base * 3) / 4)],
    "3:4": [Math.round((base * 3) / 4), base],
  };
  const [w, h] = map[aspectRatio] || [base, base];
  const snap64 = (n: number) => Math.max(256, Math.min(1024, Math.round(n / 64) * 64));
  return { width: snap64(w), height: snap64(h) };
}

function stripDataUrlPrefix(input: string): { b64: string; mime: string } {
  const match = input.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    return { mime: match[1], b64: match[2] };
  }
  return { mime: "image/png", b64: input.replace(/^data:[^;]+;base64,/, "") };
}

function buildDirectSvgSystemInstruction(
  focusMode: FocusMode,
  width: number,
  height: number,
  transparentBg: boolean,
  negativePrompt?: string
): string {
  const modeGuidance =
    focusMode === "game-asset"
      ? "Design for clean 2D game rendering: strong silhouette readability, balanced framing centered inside the canvas, and modular semantic layers (Shadow, Base Silhouette, Details, Highlights)."
      : "Design as a crisp, publication-grade Inkscape vector illustration: balanced composition, refined geometry, thoughtful color harmony, and modular Inkscape layers.";

  const negGuidance = negativePrompt?.trim()
    ? `\n- Strictly AVOID / DO NOT include: ${negativePrompt.trim()}`
    : "";

  return `You are a master vector illustrator writing production Inkscape-compatible SVG XML.
Output ONLY valid SVG XML starting with <svg and ending with </svg>. Do not include markdown fences or explanatory prose.
Requirements:
- Exact canvas: width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"
- Include xmlns="http://www.w3.org/2000/svg", xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape", xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
- ${transparentBg ? "Do NOT add an opaque full-canvas background rectangle; keep the canvas transparent." : "Include a dedicated Background layer with a cohesive backdrop."}
- Group artwork cleanly into semantic Inkscape layers using: <g inkscape:groupmode="layer" id="..." inkscape:label="..."> (e.g., Backdrop, Base Geometry, Shading & Depth, Fine Details, Highlights).
- Use rich layered cubic Bezier curves (<path>), crisp shapes, and <defs> gradients when helpful.
- Keep the user's subject, details, and intent completely pure—do not inject unrelated styles or themes.${negGuidance}
- ${modeGuidance}`;
}

export async function generateDirectSvgViaGemini(params: {
  modelId: string;
  prompt: string;
  negativePrompt?: string;
  focusMode: FocusMode;
  aspectRatio: string;
  transparentBg: boolean;
}): Promise<{ rawSvg: string; modelUsed: string }> {
  const { width, height } = dimensionsForAspectRatio(params.aspectRatio, 512);
  const systemInstruction = buildDirectSvgSystemInstruction(
    params.focusMode,
    width,
    height,
    params.transparentBg,
    params.negativePrompt
  );

  const chain = Array.from(
    new Set([params.modelId, "gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-4-hydrogen"])
  );

  let lastErr: unknown = null;
  for (const candidateModel of chain) {
    try {
      const response = await ai.models.generateContent({
        model: candidateModel,
        contents: `Create a high-craft Inkscape layered SVG for: ${params.prompt}`,
        config: {
          systemInstruction,
          temperature: 0.4,
        },
      });

      const text = response.text?.trim() || "";
      if (text.includes("<svg")) {
        return { rawSvg: text, modelUsed: candidateModel };
      }
      lastErr = new Error(`Model ${candidateModel} did not return valid SVG markup.`);
    } catch (err) {
      lastErr = err;
    }
  }

  const rawMsg = lastErr instanceof Error ? lastErr.message : String(lastErr || "Generation failed.");
  if (rawMsg.includes("503") || rawMsg.includes("UNAVAILABLE")) {
    throw new Error(
      "AI text-to-SVG models are experiencing temporary high traffic. Try again in a few seconds, select AI Horde Raster, or upload an image."
    );
  }
  throw new Error(rawMsg);
}

export async function generateDirectSvgViaOpenAICompat(params: {
  endpointUrl: string;
  apiKey?: string;
  modelName: string;
  prompt: string;
  negativePrompt?: string;
  focusMode: FocusMode;
  aspectRatio: string;
  transparentBg: boolean;
  extraHeaders?: Record<string, string>;
}): Promise<{ rawSvg: string; modelUsed: string }> {
  const { width, height } = dimensionsForAspectRatio(params.aspectRatio, 512);
  const systemInstruction = buildDirectSvgSystemInstruction(
    params.focusMode,
    width,
    height,
    params.transparentBg,
    params.negativePrompt
  );

  const url = params.endpointUrl.endsWith("/chat/completions")
    ? params.endpointUrl
    : `${params.endpointUrl.replace(/\/+$/, "")}/chat/completions`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(params.extraHeaders || {}),
  };
  if (params.apiKey) {
    headers.Authorization = `Bearer ${params.apiKey}`;
  }

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: params.modelName,
      temperature: 0.35,
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: `Create a clean layered Inkscape SVG for: ${params.prompt}` },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`External LLM error (${res.status}): ${errText.slice(0, 220)}`);
  }

  const json = await res.json();
  const content: string = json?.choices?.[0]?.message?.content || "";
  if (!content.includes("<svg")) {
    throw new Error("External LLM response did not contain valid SVG XML.");
  }
  return { rawSvg: content, modelUsed: params.modelName };
}

export async function generateViaNanoBanana3(params: {
  prompt: string;
  negativePrompt?: string;
  aspectRatio: string;
  transparentBg: boolean;
  nativeSvgLayering: boolean;
  referenceImageBase64?: string;
}): Promise<{
  svgText?: string;
  imageBuffer?: Buffer;
  imageDataUrl?: string;
  modelUsed: string;
}> {
  const betaAi = getGenAIBeta();
  const effectiveText = params.negativePrompt?.trim()
    ? `${params.prompt}\n\nSTRICTLY AVOID / DO NOT INCLUDE: ${params.negativePrompt.trim()}`
    : params.prompt;

  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
  if (params.referenceImageBase64) {
    const { b64, mime } = stripDataUrlPrefix(params.referenceImageBase64);
    parts.push({ inlineData: { mimeType: mime, data: b64 } });
    parts.push({
      text: `Keep exact character identity, face, hair, colors, and proportions from the reference image.\n\n${effectiveText}`,
    });
  } else {
    parts.push({ text: effectiveText });
  }

  if (params.nativeSvgLayering && !params.referenceImageBase64) {
    const response = await betaAi.models.generateContent({
      model: "gemini-nano-banana-3",
      contents: { parts },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        imageConfig: {
          task: ImageTask.SVG_LAYERING,
          aspectRatio: params.aspectRatio,
        },
      },
    });

    let svgText: string | undefined;
    let imageBuffer: Buffer | undefined;
    let imageDataUrl: string | undefined;

    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.thought) continue;
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType || "";
        if (mime.includes("svg")) {
          svgText = Buffer.from(part.inlineData.data, "base64").toString("utf-8");
        } else if (mime.startsWith("image/")) {
          imageBuffer = Buffer.from(part.inlineData.data, "base64");
          imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
        }
      }
    }

    if (!svgText && !imageBuffer) {
      throw new Error("Nano Banana 3 did not return SVG or image data.");
    }

    return {
      svgText,
      imageBuffer,
      imageDataUrl,
      modelUsed: "gemini-nano-banana-3 (SVG Layering)",
    };
  }

  const response = await betaAi.models.generateContent({
    model: "gemini-nano-banana-3",
    contents: { parts },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      imageConfig: {
        aspectRatio: params.aspectRatio,
        imageSize: "1K",
        background: params.transparentBg ? Background.TRANSPARENT : Background.AUTO,
      },
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.thought) continue;
    if (part.inlineData?.data) {
      const mime = part.inlineData.mimeType || "image/png";
      return {
        imageBuffer: Buffer.from(part.inlineData.data, "base64"),
        imageDataUrl: `data:${mime};base64,${part.inlineData.data}`,
        modelUsed: "gemini-nano-banana-3",
      };
    }
  }
  throw new Error("Nano Banana 3 returned no image data.");
}

export async function generateImageViaGeminiFlash(params: {
  prompt: string;
  negativePrompt?: string;
  aspectRatio: string;
  referenceImageBase64?: string;
}): Promise<{ imageBuffer: Buffer; imageDataUrl: string; modelUsed: string }> {
  const effectiveText = params.negativePrompt?.trim()
    ? `${params.prompt}\n\nSTRICTLY AVOID / DO NOT INCLUDE: ${params.negativePrompt.trim()}`
    : params.prompt;

  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
  if (params.referenceImageBase64) {
    const { b64, mime } = stripDataUrlPrefix(params.referenceImageBase64);
    parts.push({ inlineData: { mimeType: mime, data: b64 } });
    parts.push({
      text: `Maintain exact character identity, face, hair, clothing, and palette from the reference image.\n\n${effectiveText}`,
    });
  } else {
    parts.push({ text: effectiveText });
  }

  const response = await ai.models.generateContent({
    model: "gemini-3.1-flash-lite-image",
    contents: { parts },
    config: {
      imageConfig: { aspectRatio: params.aspectRatio },
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.thought) continue;
    if (part.inlineData?.data) {
      const mime = part.inlineData.mimeType || "image/png";
      return {
        imageBuffer: Buffer.from(part.inlineData.data, "base64"),
        imageDataUrl: `data:${mime};base64,${part.inlineData.data}`,
        modelUsed: "gemini-3.1-flash-lite-image",
      };
    }
  }
  throw new Error("Gemini 3.1 Flash Image returned no image data.");
}

export async function generateImageViaCloudflare(params: {
  modelId: "cloudflare-flux-schnell" | "cloudflare-sdxl-lightning";
  prompt: string;
  negativePrompt?: string;
  aspectRatio: string;
}): Promise<{ imageBuffer: Buffer; imageDataUrl: string; modelUsed: string }> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !apiToken) {
    throw new Error("Cloudflare Workers AI credentials are not configured on the server.");
  }

  const cfModel =
    params.modelId === "cloudflare-flux-schnell"
      ? "@cf/black-forest-labs/flux-1-schnell"
      : "@cf/bytedance/stable-diffusion-xl-lightning";

  const { width, height } = dimensionsForAspectRatio(params.aspectRatio, 512);
  const payload =
    params.modelId === "cloudflare-flux-schnell"
      ? {
          prompt: params.negativePrompt?.trim()
            ? `${params.prompt}. Avoid: ${params.negativePrompt.trim()}`
            : params.prompt,
          num_steps: 4,
        }
      : {
          prompt: params.prompt,
          ...(params.negativePrompt?.trim()
            ? { negative_prompt: params.negativePrompt.trim() }
            : {}),
          width,
          height,
        };

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${cfModel}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );

  if (!res.ok) {
    const msg = await res.text().catch(() => "");
    throw new Error(`Cloudflare AI error (${res.status}): ${msg.slice(0, 200)}`);
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = await res.json();
    const b64 = json?.result?.image;
    if (!b64) throw new Error("Cloudflare Workers AI returned empty JSON image.");
    const imageBuffer = Buffer.from(b64, "base64");
    return {
      imageBuffer,
      imageDataUrl: `data:image/png;base64,${b64}`,
      modelUsed: cfModel,
    };
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const mime = contentType.startsWith("image/") ? contentType.split(";")[0] : "image/png";
  return {
    imageBuffer: buf,
    imageDataUrl: `data:${mime};base64,${buf.toString("base64")}`,
    modelUsed: cfModel,
  };
}

export async function generateImageViaAiHorde(params: {
  prompt: string;
  negativePrompt?: string;
  aspectRatio: string;
  referenceImageBase64?: string;
  denoisingStrength?: number;
}): Promise<{ imageBuffer: Buffer; imageDataUrl: string; modelUsed: string }> {
  const { width, height } = dimensionsForAspectRatio(params.aspectRatio, 512);
  const headers = {
    "Content-Type": "application/json",
    apikey: "0000000000",
    "Client-Agent": "GraphiteVectorStudio:1.0:studio",
  };

  // AI Horde accepts native negative prompt after "###"
  const fullPrompt = params.negativePrompt?.trim()
    ? `${params.prompt} ### ${params.negativePrompt.trim()}`
    : params.prompt;

  const hordePayload: Record<string, unknown> = {
    prompt: fullPrompt,
    params: {
      steps: 24,
      cfg_scale: 7,
      width,
      height,
      n: 1,
      ...(params.referenceImageBase64
        ? {
            denoising_strength: Math.max(
              0.35,
              Math.min(0.85, Number(params.denoisingStrength) || 0.62)
            ),
          }
        : {}),
    },
    r2: true,
  };

  if (params.referenceImageBase64) {
    const { b64 } = stripDataUrlPrefix(params.referenceImageBase64);
    hordePayload.source_image = b64;
    hordePayload.source_processing = "img2img";
  }

  const submitRes = await fetch("https://aihorde.net/api/v2/generate/async", {
    method: "POST",
    headers,
    body: JSON.stringify(hordePayload),
  });

  if (!submitRes.ok) {
    const txt = await submitRes.text().catch(() => "");
    throw new Error(`AI Horde submit failed (${submitRes.status}): ${txt.slice(0, 180)}`);
  }

  const submitted = await submitRes.json();
  const jobId: string | undefined = submitted?.id;
  if (!jobId) {
    throw new Error("AI Horde did not return a valid job ID.");
  }

  const maxAttempts = 16;
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const statusRes = await fetch(`https://aihorde.net/api/v2/generate/status/${jobId}`, {
      headers: { "Client-Agent": "GraphiteVectorStudio:1.0:studio" },
      cache: "no-store",
    });
    if (!statusRes.ok) continue;

    const statusJson = await statusRes.json();
    if (statusJson?.faulted) {
      throw new Error("AI Horde worker faulted while generating image. Try again or upload a raster image.");
    }
    if (statusJson?.done && Array.isArray(statusJson?.generations) && statusJson.generations[0]?.img) {
      const gen = statusJson.generations[0];
      const imgUrl: string = gen.img;
      let imageBuffer: Buffer;
      let mime = "image/webp";

      if (imgUrl.startsWith("http")) {
        const imgFetch = await fetch(imgUrl, { cache: "no-store" });
        if (!imgFetch.ok) throw new Error("Failed to download AI Horde generated image.");
        mime = imgFetch.headers.get("content-type")?.split(";")[0] || "image/webp";
        imageBuffer = Buffer.from(await imgFetch.arrayBuffer());
      } else {
        imageBuffer = Buffer.from(imgUrl, "base64");
      }

      return {
        imageBuffer,
        imageDataUrl: `data:${mime};base64,${imageBuffer.toString("base64")}`,
        modelUsed: `AI Horde (${gen.model || "Community SDXL"})`,
      };
    }
  }

  throw new Error(
    "AI Horde community queue timed out after 48s. Try Direct Semantic SVG or upload a raster image to trace immediately."
  );
}
