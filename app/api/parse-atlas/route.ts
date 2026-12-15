import { NextRequest, NextResponse } from "next/server";
import { Type } from "@google/genai";
import { ai } from "@/lib/gemini";
import {
  normalizeAtlasRecipe,
  parseAtlasPromptFallback,
} from "@/lib/atlas-prompt-parser";
import type { AtlasRecipe } from "@/lib/vector-types";

export const maxDuration = 30;

const ATLAS_PLAN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    cols: { type: Type.INTEGER },
    rowsCount: { type: Type.INTEGER },
    characterPrompt: { type: Type.STRING },
    outfitPrompt: { type: Type.STRING },
    cameraPrompt: { type: Type.STRING },
    stylePrompt: { type: Type.STRING },
    negativePrompt: { type: Type.STRING },
    parseNotes: { type: Type.STRING },
    rowSpecs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER },
          name: { type: Type.STRING },
          loop: { type: Type.BOOLEAN },
          fps: { type: Type.INTEGER },
          poses: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["name", "poses"],
      },
    },
  },
  required: ["cols", "rowsCount", "characterPrompt", "rowSpecs"],
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const prompt: string = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
      return NextResponse.json(
        { error: "Paste a structured or natural sprite sheet prompt first." },
        { status: 400 }
      );
    }

    const hasGemini = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
    );

    if (!hasGemini) {
      const parsed = parseAtlasPromptFallback(prompt);
      return NextResponse.json({ recipe: parsed, usedAi: false });
    }

    const models = ["gemini-4-hydrogen", "gemini-3.5-flash-lite", "gemini-2.5-flash"];
    let lastError = "";

    for (const model of models) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: `Convert this arbitrary 2D sprite sheet / character animation description into a normalized JSON blueprint.
Preserve EVERY detail about character identity, age, proportions, outfit, camera framing, art style, and negative/avoid items without censorship or silent omission.
Handle any format: labeled blocks, Markdown tables, bullet lists, prose descriptions, unequal row counts (set cols to the largest row count or grid column count and gracefully extend/hold shorter rows), or simple animations.

User prompt:
"""
${prompt}
"""`,
          config: {
            temperature: 0.15,
            responseMimeType: "application/json",
            responseSchema: ATLAS_PLAN_SCHEMA,
          },
        });

        const text = res.text?.trim();
        if (!text) continue;
        const rawJson = JSON.parse(text) as Partial<AtlasRecipe> & { parseNotes?: string };
        const normalized = normalizeAtlasRecipe(rawJson, prompt);
        return NextResponse.json({
          recipe: normalized,
          usedAi: true,
          modelUsed: model,
        });
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    // Never fail hard if LLM rate-limits or rejects; gracefully fall back to heuristic multi-format parser
    const fallback = parseAtlasPromptFallback(prompt);
    return NextResponse.json({
      recipe: {
        ...fallback,
        parseNotes: `Heuristic fallback active (${lastError ? "AI parser unavailable" : "offline mode"}). Review and adjust rows/poses below.`,
      },
      usedAi: false,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to parse sprite prompt.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
