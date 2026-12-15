import { NextRequest, NextResponse } from "next/server";
import { ai } from "@/lib/gemini";
import { TEXT_ENHANCEMENT_CHAIN } from "@/lib/models";
import type { FocusMode } from "@/lib/vector-types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const prompt: string = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const focusMode: FocusMode = body.focusMode === "game-asset" ? "game-asset" : "vector";

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
    }

    const instruction =
      focusMode === "game-asset"
        ? `Refine the user's raw prompt into a clean, readable 2D game asset prompt suitable for clean silhouette vectorization.
Preserve 100% of the user's exact subject, pose, apparel, and style—never invent unwanted themes or styles.
Clarify silhouette edges, material contrast, color separation, and clean uncluttered framing in 2–3 concise sentences. Output ONLY the refined prompt.`
        : `Refine the user's raw prompt for high-craft vector artwork & Inkscape layering.
Preserve 100% of the user's exact subject, proportions, apparel, and aesthetic intent—never force extra styles or themes.
Clarify clean color boundaries, line quality, balanced composition, and lighting separation in 2–3 concise sentences. Output ONLY the refined prompt.`;

    let lastError: unknown = null;
    for (const model of TEXT_ENHANCEMENT_CHAIN) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: instruction,
            temperature: 0.4,
          },
        });
        const refined = response.text?.trim();
        if (refined) {
          return NextResponse.json({ enhancedPrompt: refined, modelUsed: model });
        }
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError || new Error("Prompt refinement failed.");
  } catch (error: unknown) {
    console.error("Prompt enhance error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to refine prompt." },
      { status: 500 }
    );
  }
}
