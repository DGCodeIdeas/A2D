import { NextRequest, NextResponse } from "next/server";
import { vectorizeImageToInkscape } from "@/lib/inkscape-vectorizer";
import { DEFAULT_TRACE_SETTINGS, type TraceSettings } from "@/lib/vector-types";

export const maxDuration = 45;

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const imageBase64: unknown = body.imageBase64;
    const title: string = typeof body.title === "string" && body.title.trim() ? body.title.trim() : "Vector Project";
    const targetSize: number = Math.max(128, Math.min(1024, Number(body.targetSize) || 512));

    if (typeof imageBase64 !== "string" || imageBase64.length === 0) {
      return NextResponse.json(
        { error: "Source raster image is required for live re-trace." },
        { status: 400 }
      );
    }

    const match = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    const mime = (match ? match[1] : body.imageMimeType || "image/png").toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      return NextResponse.json(
        { error: `Unsupported image MIME type: ${mime}` },
        { status: 400 }
      );
    }

    const b64 = match ? match[2] : imageBase64;
    const buffer = Buffer.from(b64, "base64");
    if (!buffer.length || buffer.length > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Invalid or oversized raster image (max 10MB)." },
        { status: 400 }
      );
    }

    const traceSettings: TraceSettings = {
      ...DEFAULT_TRACE_SETTINGS,
      ...(body.traceSettings || {}),
    };

    const result = vectorizeImageToInkscape(buffer, {
      targetSize,
      title,
      traceSettings,
    });

    return NextResponse.json({
      svg: result.inkscapeSvg,
      plainSvg: result.plainSvg,
      palette: result.palette,
      layers: result.layers,
      stats: result.stats,
      traceSettings,
    });
  } catch (error: unknown) {
    console.error("Re-trace error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Live re-trace failed." },
      { status: 500 }
    );
  }
}
