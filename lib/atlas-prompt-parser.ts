import type { AtlasRecipe, AtlasRowSpec } from "@/lib/vector-types";

const DEFAULT_ROW_NAMES = [
  "IDLE",
  "WALK",
  "RUN",
  "JUMP",
  "LOW STANCE",
  "SQUAT",
  "ACTION",
  "EFFORT",
];

function clampInt(n: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function splitPoseList(rawList: string): string[] {
  const trimmed = rawList.trim();
  if (!trimmed) return [];
  // Prefer semicolons or pipes when present, otherwise commas or numbered tokens
  if (trimmed.includes(";")) {
    return trimmed
      .split(";")
      .map((s) => s.replace(/^\d+[\).\s-]+/, "").trim())
      .filter(Boolean);
  }
  if (trimmed.includes("|")) {
    return trimmed
      .split("|")
      .map((s) => s.replace(/^\d+[\).\s-]+/, "").trim())
      .filter(Boolean);
  }
  if (/(?:^|\s)\d+[\).]\s+/.test(trimmed)) {
    return trimmed
      .split(/\s*\d+[\).]\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return trimmed
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function padOrFitPoses(poses: string[], rowName: string, cols: number): string[] {
  const clean = poses.map((p) => p.trim()).filter(Boolean);
  if (clean.length === 0) {
    return Array.from({ length: cols }, (_, i) => `${rowName.toLowerCase()} frame ${i + 1}`);
  }
  if (clean.length === cols) return clean;
  if (clean.length > cols) return clean.slice(0, cols);
  const out = [...clean];
  while (out.length < cols) {
    const idx = out.length;
    out.push(clean[idx % clean.length] || `${rowName.toLowerCase()} hold ${idx + 1}`);
  }
  return out;
}

export function normalizeAtlasRecipe(
  raw: Partial<AtlasRecipe> & { parseNotes?: string },
  originalPrompt: string = ""
): AtlasRecipe & { parseNotes: string } {
  const detectedRows = Array.isArray(raw.rowSpecs) ? raw.rowSpecs : [];
  const maxPoseLen = detectedRows.reduce(
    (max, r) => Math.max(max, Array.isArray(r.poses) ? r.poses.length : 0),
    0
  );

  const cols = clampInt(
    raw.cols ?? (maxPoseLen > 0 ? maxPoseLen : 4),
    1,
    12,
    4
  );
  const rowsCount = clampInt(
    raw.rowsCount ?? (detectedRows.length > 0 ? detectedRows.length : 4),
    1,
    12,
    4
  );
  const cellSize = clampInt(raw.cellSize ?? 256, 64, 512, 256);

  const rowSpecs: AtlasRowSpec[] = Array.from({ length: rowsCount }, (_, idx) => {
    const existing = detectedRows[idx];
    const name =
      (existing?.name || DEFAULT_ROW_NAMES[idx] || `ROW ${idx + 1}`)
        .trim()
        .slice(0, 48) || `ROW ${idx + 1}`;
    const upper = name.toUpperCase();
    const defaultLoop =
      upper.includes("IDLE") ||
      upper.includes("WALK") ||
      upper.includes("RUN") ||
      upper.includes("LOOP");
    return {
      index: idx,
      name,
      loop: existing?.loop ?? defaultLoop,
      fps: clampInt(existing?.fps ?? (upper.includes("RUN") ? 12 : upper.includes("IDLE") ? 6 : 8), 1, 30, 8),
      poses: padOrFitPoses(Array.isArray(existing?.poses) ? existing.poses : [], name, cols),
    };
  });

  const characterPrompt = (raw.characterPrompt || originalPrompt || "")
    .trim()
    .slice(0, 3500);
  const outfitPrompt = (raw.outfitPrompt || "").trim().slice(0, 1500);
  const cameraPrompt = (
    raw.cameraPrompt ||
    "Orthographic view, centered full body inside square cell, consistent scale and baseline."
  )
    .trim()
    .slice(0, 800);
  const stylePrompt = (
    raw.stylePrompt ||
    "Crisp 2D game art, clean outlines, consistent palette, flat transparent background."
  )
    .trim()
    .slice(0, 800);
  const negativePrompt = (
    raw.negativePrompt ||
    "deformed anatomy, extra limbs, cropped frame, text, labels, watermark, grid lines, background clutter"
  )
    .trim()
    .slice(0, 3500);

  return {
    cols,
    rowsCount,
    cellSize,
    characterPrompt,
    outfitPrompt,
    cameraPrompt,
    stylePrompt,
    negativePrompt,
    rowSpecs,
    parseNotes:
      raw.parseNotes ||
      `Normalized ${cols}×${rowsCount} sprite atlas (${cols * rowsCount} total frames). Edit any row or pose below before generating.`,
  };
}

/**
 * Resilient multi-format heuristic parser supporting labeled blocks, Markdown tables,
 * bullet lists, numbered pose lists, inline counts (e.g. "idle (4), walk (6)"),
 * or plain natural prose without assuming strict syntax.
 */
export function parseAtlasPromptFallback(rawPrompt: string): AtlasRecipe & { parseNotes: string } {
  const prompt = rawPrompt.trim();
  if (!prompt) {
    return normalizeAtlasRecipe({}, "");
  }

  let cols: number | undefined;
  let rowsCount: number | undefined;

  // Match "8 columns x 8 rows", "8x8", "6 cols by 4 rows"
  const colRowMatch =
    prompt.match(/(\d{1,2})\s*(?:columns?|cols?)\s*[×xX*by]+\s*(\d{1,2})\s*(?:rows?)/i) ||
    prompt.match(/(\d{1,2})\s*[×xX]\s*(\d{1,2})\s*(?:grid|cells|sprites?|atlas|sheet|frames)/i) ||
    prompt.match(/\b(\d{1,2})\s*[×xX]\s*(\d{1,2})\b/);

  if (colRowMatch) {
    cols = Number(colRowMatch[1]);
    rowsCount = Number(colRowMatch[2]);
  } else {
    const stripFramesMatch = prompt.match(/(\d{1,2})\s*[-\s]?frames?/i);
    if (stripFramesMatch) {
      cols = Number(stripFramesMatch[1]);
      rowsCount = 1;
    }
  }

  const lines = prompt.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const sectionBuckets: Record<string, string[]> = {
    character: [],
    outfit: [],
    camera: [],
    style: [],
    background: [],
    avoid: [],
    other: [],
  };

  const extractedRows: AtlasRowSpec[] = [];
  let activeSection: keyof typeof sectionBuckets = "other";

  for (const line of lines) {
    // 1) Explicit Row definitions: "Row 1 IDLE (8 poses, looping): a; b; c" OR "- Idle (4): a, b, c"
    const rowMatch =
      line.match(/^(?:[-*•]\s*)?(?:row\s*(\d+)\s*[-–:]?\s*)?([A-Za-z0-9 _/-]{2,36}?)(?:\s*\(([^)]*)\))?\s*:\s*(.+)$/i);

    if (rowMatch) {
      const explicitRowNum = rowMatch[1];
      const heading = rowMatch[2].trim();
      const parenMeta = (rowMatch[3] || "").trim();
      const body = rowMatch[4].trim();
      const upperHeading = heading.toUpperCase();

      // Check if it's a known global section header rather than an animation row
      if (
        !explicitRowNum &&
        /^(CHARACTER|SUBJECT|HERO|OUTFIT|COSTUME|CLOTHING|LAYOUT|GRID|CAMERA|VIEW|BACKGROUND|BG|STYLE|RENDER|AVOID|NEGATIVE|DO NOT INCLUDE|EXCLUDE)/i.test(
          upperHeading
        )
      ) {
        if (/^(CHARACTER|SUBJECT|HERO)/i.test(upperHeading)) {
          activeSection = "character";
          sectionBuckets.character.push(body);
        } else if (/^(OUTFIT|COSTUME|CLOTHING)/i.test(upperHeading)) {
          activeSection = "outfit";
          sectionBuckets.outfit.push(body);
        } else if (/^(CAMERA|VIEW)/i.test(upperHeading)) {
          activeSection = "camera";
          sectionBuckets.camera.push(body);
        } else if (/^(STYLE|RENDER)/i.test(upperHeading)) {
          activeSection = "style";
          sectionBuckets.style.push(body);
        } else if (/^(BACKGROUND|BG)/i.test(upperHeading)) {
          activeSection = "background";
          sectionBuckets.background.push(body);
        } else if (/^(AVOID|NEGATIVE|DO NOT INCLUDE|EXCLUDE)/i.test(upperHeading)) {
          activeSection = "avoid";
          sectionBuckets.avoid.push(body);
        } else {
          activeSection = "other";
          sectionBuckets.other.push(body);
        }
        continue;
      }

      // Check if it looks like an animation row (explicit "Row N" or contains pose separators or pose/frame metadata)
      const looksLikeAnimationRow =
        Boolean(explicitRowNum) ||
        /\b(idle|walk|run|jump|attack|crouch|squat|dash|hurt|die|death|hit|fall|stance|cast|effort|climb|swim)\b/i.test(heading) ||
        /\b(pose|poses|frame|frames|loop|looping)\b/i.test(parenMeta) ||
        body.includes(";");

      if (looksLikeAnimationRow) {
        const poses = splitPoseList(body);
        const loop = /loop/i.test(parenMeta) || /^(idle|walk|run|fly|swim)/i.test(heading);
        extractedRows.push({
          index: extractedRows.length,
          name: heading,
          loop,
          fps: /run|sprint|dash/i.test(heading) ? 12 : /idle/i.test(heading) ? 6 : 8,
          poses,
        });
        activeSection = "other";
        continue;
      }
    }

    // 2) Markdown table row: "| Row 1 | IDLE | stand, step | "
    if (line.startsWith("|") && line.endsWith("|")) {
      const cells = line
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean);
      if (
        cells.length >= 2 &&
        !cells.every((c) => /^-+$/.test(c)) &&
        !/^(row|animation|state)$/i.test(cells[0])
      ) {
        const name = cells.length >= 3 && /^row/i.test(cells[0]) ? cells[1] : cells[0];
        const poseRaw = cells[cells.length - 1];
        const poses = splitPoseList(poseRaw);
        if (poses.length > 0) {
          extractedRows.push({
            index: extractedRows.length,
            name,
            loop: /^(idle|walk|run)/i.test(name),
            fps: 8,
            poses,
          });
          continue;
        }
      }
    }

    // 3) Section header with dash separator (e.g. "CHARACTER — identical in every frame: ...")
    const emDashSection = line.match(
      /^(CHARACTER|OUTFIT|LAYOUT|CAMERA|BACKGROUND|STYLE|AVOID\s*\/?\s*DO NOT INCLUDE|NEGATIVE)\s*(?:[—–:-]+[^:]*:|[—–:-]+)\s*(.+)$/i
    );
    if (emDashSection) {
      const h = emDashSection[1].toUpperCase();
      const val = emDashSection[2].trim();
      if (h.startsWith("CHARACTER")) {
        activeSection = "character";
        sectionBuckets.character.push(val);
      } else if (h.startsWith("OUTFIT")) {
        activeSection = "outfit";
        sectionBuckets.outfit.push(val);
      } else if (h.startsWith("CAMERA")) {
        activeSection = "camera";
        sectionBuckets.camera.push(val);
      } else if (h.startsWith("STYLE")) {
        activeSection = "style";
        sectionBuckets.style.push(val);
      } else if (h.startsWith("BACKGROUND")) {
        activeSection = "background";
        sectionBuckets.background.push(val);
      } else if (h.startsWith("AVOID") || h.startsWith("NEGATIVE")) {
        activeSection = "avoid";
        sectionBuckets.avoid.push(val);
      }
      continue;
    }

    sectionBuckets[activeSection].push(line);
  }

  // Extract inline "avoid ..." or "no X, Y" if no explicit AVOID block existed
  if (sectionBuckets.avoid.length === 0) {
    const inlineNeg = prompt.match(/(?:avoid|negative(?:\s+prompt)?|do not include|exclude)\s*[:-]\s*([^\n]+)/i);
    if (inlineNeg) {
      sectionBuckets.avoid.push(inlineNeg[1].trim());
    }
  }

  const characterJoined = [
    ...sectionBuckets.character,
    ...sectionBuckets.outfit,
  ]
    .join(" ")
    .trim();

  const characterPrompt =
    characterJoined ||
    sectionBuckets.other.slice(0, 3).join(" ").trim() ||
    prompt.slice(0, 1200);

  return normalizeAtlasRecipe(
    {
      cols: cols ?? (extractedRows[0]?.poses.length || 4),
      rowsCount: rowsCount ?? (extractedRows.length || 4),
      cellSize: 256,
      characterPrompt,
      outfitPrompt: sectionBuckets.outfit.join(" ").trim(),
      cameraPrompt: sectionBuckets.camera.join(" ").trim() || undefined,
      stylePrompt: [
        ...sectionBuckets.style,
        ...sectionBuckets.background,
      ]
        .join(" ")
        .trim() || undefined,
      negativePrompt: sectionBuckets.avoid.join(", ").trim() || undefined,
      rowSpecs: extractedRows,
      parseNotes: extractedRows.length
        ? `Parsed ${extractedRows.length} animation row(s) with multi-format heuristic fallback.`
        : "No explicit row headers found — generated default animation row slots from your character prompt. Edit any row/pose below.",
    },
    prompt
  );
}
