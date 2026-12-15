"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Wand2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Upload,
  Sparkles,
  Grid2x2,
  AlignVerticalJustifyEnd,
  RefreshCw,
  Download,
  Layers,
  Lock,
  Plus,
  Trash2,
  ChevronRight,
} from "lucide-react";
import {
  computeFootBaselineAlignment,
  exportCompleteAtlasBundle,
  generateGodotSpriteFramesTres,
  generatePhaserTexturePackerJson,
  normalizeSingleFrameImage,
  sliceSheetIntoGridCells,
} from "@/lib/atlas-utils";
import { downloadFile, slugifyFilename } from "@/lib/export-utils";
import { normalizeAtlasRecipe } from "@/lib/atlas-prompt-parser";
import type {
  AIProviderOption,
  AtlasCell,
  AtlasGenerationMode,
  AtlasRecipe,
  SpriteAtlasState,
} from "@/lib/vector-types";

interface SpriteAtlasStudioProps {
  projectTitle: string;
  initialPrompt: string;
  initialNegativePrompt: string;
  initialRecipe?: AtlasRecipe;
  providers: AIProviderOption[];
  selectedModelId: string;
  onSelectModelId: (id: string) => void;
  onSaveAtlasRecipe: (recipe: AtlasRecipe, negativePrompt: string) => void;
  onVectorizeCellToCanvas: (imageUrl: string, poseLabel: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

function buildInitialCells(recipe: AtlasRecipe, prevCells: AtlasCell[] = []): AtlasCell[] {
  const cells: AtlasCell[] = [];
  for (let r = 0; r < recipe.rowsCount; r++) {
    const rowSpec = recipe.rowSpecs[r];
    for (let c = 0; c < recipe.cols; c++) {
      const existing = prevCells.find((p) => p.row === r && p.col === c);
      cells.push({
        row: r,
        col: c,
        posePrompt: rowSpec?.poses[c] || `${rowSpec?.name || "pose"} frame ${c + 1}`,
        imageUrl: existing?.imageUrl,
        svg: existing?.svg,
        offsetX: existing?.offsetX || 0,
        offsetY: existing?.offsetY || 0,
        scale: existing?.scale || 1,
        bbox: existing?.bbox,
        status: existing?.status || "empty",
      });
    }
  }
  return cells;
}

export function SpriteAtlasStudio({
  projectTitle,
  initialPrompt,
  initialNegativePrompt,
  initialRecipe,
  providers,
  selectedModelId,
  onSelectModelId,
  onSaveAtlasRecipe,
  onVectorizeCellToCanvas,
  onNotify,
  onError,
}: SpriteAtlasStudioProps) {
  const defaultRecipe = initialRecipe || normalizeAtlasRecipe({}, initialPrompt);

  const [rawPrompt, setRawPrompt] = useState<string>(initialPrompt);
  const [atlas, setAtlas] = useState<SpriteAtlasState>(() => ({
    ...defaultRecipe,
    negativePrompt: initialNegativePrompt || defaultRecipe.negativePrompt,
    generationMode: "anchor-batch",
    autoAlignBaseline: true,
    marginPx: 12,
    backgroundStyle: "transparent",
    cells: buildInitialCells(defaultRecipe),
  }));

  const [isParsing, setIsParsing] = useState(false);
  const [selectedCellCoord, setSelectedCellCoord] = useState<{ row: number; col: number }>({
    row: 0,
    col: 0,
  });
  const [activePreviewRow, setActivePreviewRow] = useState<number>(0);
  const [previewCol, setPreviewCol] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [onionSkin, setOnionSkin] = useState<boolean>(false);
  const [denoisingStrength, setDenoisingStrength] = useState<number>(0.62);
  const [batchRunning, setBatchRunning] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<string>("");

  const cancelBatchRef = useRef<boolean>(false);
  const anchorInputRef = useRef<HTMLInputElement>(null);
  const sheetUploadRef = useRef<HTMLInputElement>(null);
  const cellUploadRef = useRef<HTMLInputElement>(null);

  const selectedCell =
    atlas.cells.find(
      (c) => c.row === selectedCellCoord.row && c.col === selectedCellCoord.col
    ) || atlas.cells[0];

  const currentRowSpec = atlas.rowSpecs[activePreviewRow] || atlas.rowSpecs[0];
  const currentRowFps = currentRowSpec?.fps || 8;

  // Live FPS Row Animation Loop
  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = Math.max(33, Math.round(1000 / Math.max(1, currentRowFps)));
    const timer = setInterval(() => {
      setPreviewCol((prev) => (prev + 1) % Math.max(1, atlas.cols));
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isPlaying, currentRowFps, atlas.cols]);

  // Keep synced cell array whenever grid dimensions change
  const applyRecipeUpdate = (nextRecipe: AtlasRecipe & { parseNotes?: string }) => {
    setAtlas((prev) => ({
      ...prev,
      ...nextRecipe,
      cells: buildInitialCells(nextRecipe, prev.cells),
    }));
  };

  const handleParsePrompt = async () => {
    if (!rawPrompt.trim()) {
      onError("Paste a sprite sheet description or prompt first.");
      return;
    }
    setIsParsing(true);
    try {
      const res = await fetch("/api/parse-atlas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: rawPrompt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Prompt parse failed.");
      const parsed: AtlasRecipe & { parseNotes?: string } = data.recipe;
      applyRecipeUpdate(parsed);
      onSaveAtlasRecipe(parsed, parsed.negativePrompt);
      onNotify(
        `Parsed ${parsed.cols}×${parsed.rowsCount} atlas (${parsed.rowSpecs.length} rows)`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not parse sprite prompt.");
    } finally {
      setIsParsing(false);
    }
  };

  const buildCellFullPrompt = (row: number, col: number): string => {
    const rowSpec = atlas.rowSpecs[row];
    const cell = atlas.cells.find((c) => c.row === row && c.col === col);
    const poseText = cell?.posePrompt || rowSpec?.poses[col] || "standing pose";

    return [
      `Single 2D game sprite character frame, centered in a square frame with even transparent margin.`,
      atlas.characterPrompt,
      atlas.outfitPrompt ? `Outfit: ${atlas.outfitPrompt}` : "",
      `Action / Pose (${rowSpec?.name || "Pose"} frame ${col + 1}): ${poseText}`,
      atlas.cameraPrompt ? `Camera: ${atlas.cameraPrompt}` : "",
      atlas.stylePrompt ? `Style: ${atlas.stylePrompt}` : "",
      `Flat solid neutral backdrop, no grid lines, no text, no watermark, full body uncropped.`,
    ]
      .filter(Boolean)
      .join(" ");
  };

  const generateSingleCellFrame = async (
    row: number,
    col: number,
    overrideAnchorUrl?: string
  ): Promise<string | undefined> => {
    setAtlas((prev) => ({
      ...prev,
      cells: prev.cells.map((c) =>
        c.row === row && c.col === col ? { ...c, status: "generating", error: undefined } : c
      ),
    }));

    try {
      const promptText = buildCellFullPrompt(row, col);
      const anchor = overrideAnchorUrl ?? atlas.anchorImageUrl;

      // Prefer raster generator for Sprite Atlas frames when user left default SVG model selected
      const effectiveModel =
        selectedModelId === "gemini-4-hydrogen" || selectedModelId === "gemini-3.5-flash-lite"
          ? "ai-horde-sdxl"
          : selectedModelId;

      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptText,
          negativePrompt: atlas.negativePrompt,
          focusMode: "game-asset",
          modelId: effectiveModel,
          aspectRatio: "1:1",
          transparentBg: true,
          skipVectorize: true,
          targetSize: atlas.cellSize,
          referenceImageBase64:
            atlas.generationMode === "anchor-batch" && anchor ? anchor : undefined,
          denoisingStrength,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Generation failed (${res.status})`);
      const rawUrl: string | undefined = data.sourceImageUrl;
      if (!rawUrl) throw new Error("Provider returned no frame image.");

      const normalized = await normalizeSingleFrameImage(rawUrl, atlas.cellSize, true);

      setAtlas((prev) => ({
        ...prev,
        // Automatically promote Frame 0,0 as anchor if user hasn't locked one yet in anchor-batch
        anchorImageUrl:
          !prev.anchorImageUrl && row === 0 && col === 0
            ? normalized.imageUrl
            : prev.anchorImageUrl,
        cells: prev.cells.map((c) =>
          c.row === row && c.col === col
            ? {
                ...c,
                imageUrl: normalized.imageUrl,
                bbox: normalized.bbox,
                status: "ready",
              }
            : c
        ),
      }));

      return normalized.imageUrl;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Frame failed";
      setAtlas((prev) => ({
        ...prev,
        cells: prev.cells.map((c) =>
          c.row === row && c.col === col ? { ...c, status: "error", error: msg } : c
        ),
      }));
      return undefined;
    }
  };

  const handleGenerateAnchor = async () => {
    const anchorUrl = await generateSingleCellFrame(0, 0);
    if (anchorUrl) {
      setAtlas((prev) => ({ ...prev, anchorImageUrl: anchorUrl }));
      onNotify("Locked canonical character anchor in Frame (1,1)");
    }
  };

  const handleRunBatch = async (onlyRow?: number) => {
    cancelBatchRef.current = false;
    setBatchRunning(true);

    let activeAnchor = atlas.anchorImageUrl;
    const targets = atlas.cells.filter((c) =>
      onlyRow !== undefined ? c.row === onlyRow : true
    );

    for (let i = 0; i < targets.length; i++) {
      if (cancelBatchRef.current) break;
      const cell = targets[i];
      const rowName = atlas.rowSpecs[cell.row]?.name || `Row ${cell.row + 1}`;
      setBatchProgress(
        `Rendering ${rowName} · Frame ${cell.col + 1}/${atlas.cols} (${i + 1}/${targets.length})`
      );

      if (
        atlas.generationMode === "anchor-batch" &&
        !activeAnchor &&
        cell.row === 0 &&
        cell.col === 0
      ) {
        const first = await generateSingleCellFrame(0, 0);
        if (first) activeAnchor = first;
      } else if (cell.status !== "ready") {
        await generateSingleCellFrame(cell.row, cell.col, activeAnchor);
      }
    }

    if (atlas.autoAlignBaseline && !cancelBatchRef.current) {
      setAtlas((prev) => ({ ...prev }));
      await handleAlignBaselines();
    }

    setBatchRunning(false);
    setBatchProgress("");
  };

  const handleGenerateSingleShotSheet = async () => {
    setBatchRunning(true);
    setBatchProgress("Synthesizing full grid sheet & slicing cells...");
    try {
      const sheetPrompt = [
        rawPrompt.trim() || atlas.characterPrompt,
        `Arrange cleanly in ${atlas.cols} columns by ${atlas.rowsCount} rows on flat transparent/neutral backdrop, no grid lines, no text.`,
      ].join(" ");

      const effectiveModel =
        selectedModelId === "gemini-4-hydrogen" || selectedModelId === "gemini-3.5-flash-lite"
          ? "ai-horde-sdxl"
          : selectedModelId;

      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: sheetPrompt,
          negativePrompt: atlas.negativePrompt,
          focusMode: "game-asset",
          modelId: effectiveModel,
          aspectRatio: atlas.cols === atlas.rowsCount ? "1:1" : "16:9",
          transparentBg: true,
          skipVectorize: true,
          targetSize: 1024,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.sourceImageUrl) {
        throw new Error(data.error || "Single-shot atlas generation failed.");
      }
      await handleSliceUploadedSheet(data.sourceImageUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Single-shot generation failed.");
    } finally {
      setBatchRunning(false);
      setBatchProgress("");
    }
  };

  const handleSliceUploadedSheet = async (sheetDataUrl: string) => {
    const sliced = await sliceSheetIntoGridCells(
      sheetDataUrl,
      atlas.cols,
      atlas.rowsCount,
      atlas.cellSize,
      true
    );
    setAtlas((prev) => {
      const nextCells = prev.cells.map((cell) => {
        const match = sliced.find((s) => s.row === cell.row && s.col === cell.col);
        if (!match) return cell;
        return {
          ...cell,
          imageUrl: match.imageUrl,
          bbox: match.bbox,
          status: "ready" as const,
        };
      });
      return { ...prev, cells: nextCells };
    });
    if (atlas.autoAlignBaseline) {
      setTimeout(() => {
        void handleAlignBaselines();
      }, 60);
    }
    onNotify(`Sliced ${sliced.length} cells (${atlas.cols}×${atlas.rowsCount})`);
  };

  const handleAlignBaselines = async () => {
    const aligned = await computeFootBaselineAlignment(
      atlas.cells,
      atlas.cellSize,
      atlas.marginPx
    );
    setAtlas((prev) => ({ ...prev, cells: aligned }));
    onNotify("Aligned character foot baselines across ready cells");
  };

  const handleDimensionChange = (nextCols: number, nextRows: number) => {
    const normalized = normalizeAtlasRecipe(
      {
        ...atlas,
        cols: nextCols,
        rowsCount: nextRows,
      },
      rawPrompt
    );
    applyRecipeUpdate(normalized);
  };

  const previewRowCells = atlas.cells.filter((c) => c.row === activePreviewRow);
  const currentAnimCell = previewRowCells[previewCol % Math.max(1, previewRowCells.length)];
  const prevAnimCell =
    previewRowCells[
      (previewCol - 1 + Math.max(1, previewRowCells.length)) %
        Math.max(1, previewRowCells.length)
    ];

  const readyCount = atlas.cells.filter((c) => c.status === "ready").length;

  return (
    <div className="flex-1 h-full flex flex-col lg:flex-row bg-[#09090B] overflow-hidden">
      {/* Left Atlas Planner & Blueprint Column */}
      <div className="w-full lg:w-[340px] xl:w-[372px] shrink-0 bg-[#111214] border-r border-white/[0.08] flex flex-col overflow-hidden">
        <div className="p-3 border-b border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-100">
              Switchable Atlas Mode
            </span>
            <span className="font-mono text-[10px] tabular-nums text-zinc-400">
              {readyCount}/{atlas.cells.length} ready
            </span>
          </div>
          <div className="grid grid-cols-3 bg-[#09090B] border border-white/[0.08] rounded p-0.5 gap-0.5">
            {(
              [
                { id: "anchor-batch", label: "Anchor + Batch" },
                { id: "single-shot", label: "Shot + Slicer" },
                { id: "manual", label: "Cell Matrix" },
              ] as Array<{ id: AtlasGenerationMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setAtlas((prev) => ({ ...prev, generationMode: m.id }))}
                className={`py-1 text-[10px] font-medium rounded-[3px] transition-colors cursor-pointer ${
                  atlas.generationMode === m.id
                    ? "bg-[#18181B] text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {/* Step 1: Tolerant Prompt Ingestion */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-zinc-300">
                Any Prompt / Structured Sheet Spec
              </label>
              <button
                type="button"
                disabled={isParsing || !rawPrompt.trim()}
                onClick={handleParsePrompt}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-100 text-zinc-950 text-[11px] font-semibold hover:bg-zinc-200 disabled:opacity-40 cursor-pointer"
              >
                <Wand2 className="w-3 h-3" />
                <span>{isParsing ? "Parsing..." : "Parse Plan"}</span>
              </button>
            </div>
            <textarea
              rows={4}
              value={rawPrompt}
              onChange={(e) => setRawPrompt(e.target.value)}
              placeholder="Paste any format: 8x8 spec with Row 1 IDLE..., Markdown table, bullet list, or plain character + actions prose..."
              className="w-full rounded-md bg-[#09090B] border border-white/[0.09] focus:border-white/25 px-2.5 py-2 text-[11px] leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:outline-none resize-y"
            />
            {atlas.parseNotes && (
              <p className="text-[10px] text-zinc-500 leading-snug">{atlas.parseNotes}</p>
            )}
          </div>

          {/* Grid Geometry & Engine */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.06]">
            <label className="space-y-1 text-[10px] text-zinc-400">
              <span>Columns</span>
              <input
                type="number"
                min={1}
                max={12}
                value={atlas.cols}
                onChange={(e) => handleDimensionChange(Number(e.target.value) || 4, atlas.rowsCount)}
                className="w-full rounded bg-[#09090B] border border-white/[0.09] px-2 py-1 font-mono text-xs text-zinc-100"
              />
            </label>
            <label className="space-y-1 text-[10px] text-zinc-400">
              <span>Rows</span>
              <input
                type="number"
                min={1}
                max={12}
                value={atlas.rowsCount}
                onChange={(e) => handleDimensionChange(atlas.cols, Number(e.target.value) || 4)}
                className="w-full rounded bg-[#09090B] border border-white/[0.09] px-2 py-1 font-mono text-xs text-zinc-100"
              />
            </label>
            <label className="space-y-1 text-[10px] text-zinc-400">
              <span>Cell px</span>
              <select
                value={atlas.cellSize}
                onChange={(e) => setAtlas((p) => ({ ...p, cellSize: Number(e.target.value) }))}
                className="w-full rounded bg-[#09090B] border border-white/[0.09] px-1.5 py-1 font-mono text-xs text-zinc-100"
              >
                {[64, 128, 192, 256, 384, 512].map((sz) => (
                  <option key={sz} value={sz} className="bg-[#18181B]">
                    {sz}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Model Selector */}
          <label className="block space-y-1 text-[10px] text-zinc-400">
            <span>Sprite Frame Engine (Raster recommended for batching)</span>
            <select
              value={selectedModelId}
              onChange={(e) => onSelectModelId(e.target.value)}
              className="w-full rounded bg-[#09090B] border border-white/[0.09] px-2 py-1.5 text-xs text-zinc-100"
            >
              {providers.map((p) => (
                <option key={p.id} value={p.id} disabled={!p.available} className="bg-[#18181B]">
                  {p.name} ({p.available ? p.pipelineKind : "Unavailable"})
                </option>
              ))}
            </select>
          </label>

          {/* Character Anchor Reference Section */}
          {atlas.generationMode === "anchor-batch" && (
            <div className="rounded-md bg-[#09090B] border border-white/[0.08] p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-200">
                  <Lock className="w-3 h-3 text-sky-400" />
                  <span>Character Reference Anchor</span>
                </span>
                <input
                  ref={anchorInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => {
                      const url = String(r.result || "");
                      if (url) {
                        void normalizeSingleFrameImage(url, atlas.cellSize, true).then((n) => {
                          setAtlas((p) => ({ ...p, anchorImageUrl: n.imageUrl }));
                        });
                      }
                    };
                    r.readAsDataURL(f);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => anchorInputRef.current?.click()}
                  className="text-[10px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  Upload Ref
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-16 h-16 rounded border border-white/[0.08] canvas-checkerboard shrink-0 flex items-center justify-center overflow-hidden">
                  {atlas.anchorImageUrl ? (
                    <img src={atlas.anchorImageUrl} alt="Character anchor" className="w-full h-full object-contain" />
                  ) : (
                    <span className="text-[9px] text-zinc-600 text-center px-1">No Anchor</span>
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={batchRunning}
                      onClick={() => void handleGenerateAnchor()}
                      className="flex-1 py-1 px-2 rounded bg-[#18181B] border border-white/[0.1] text-[11px] text-zinc-200 hover:text-white cursor-pointer disabled:opacity-40"
                    >
                      {atlas.anchorImageUrl ? "Re-Roll Anchor" : "Create Anchor"}
                    </button>
                    {atlas.anchorImageUrl && (
                      <button
                        type="button"
                        onClick={() => setAtlas((p) => ({ ...p, anchorImageUrl: undefined }))}
                        className="px-2 py-1 rounded text-[11px] text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <label className="block space-y-0.5 text-[10px] text-zinc-400">
                    <div className="flex justify-between">
                      <span>Pose Freedom (img2img)</span>
                      <span className="font-mono text-zinc-300">{denoisingStrength.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={0.82}
                      step={0.02}
                      value={denoisingStrength}
                      onChange={(e) => setDenoisingStrength(Number(e.target.value))}
                      className="w-full graphite-slider"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Single-Shot Sheet Uploader */}
          {atlas.generationMode === "single-shot" && (
            <div className="rounded-md bg-[#09090B] border border-white/[0.08] p-2.5 space-y-2">
              <input
                ref={sheetUploadRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onload = () => {
                    const url = String(r.result || "");
                    if (url) void handleSliceUploadedSheet(url);
                  };
                  r.readAsDataURL(f);
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={batchRunning}
                onClick={handleGenerateSingleShotSheet}
                className="w-full py-1.5 rounded bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-zinc-200 cursor-pointer disabled:opacity-40"
              >
                Generate Full {atlas.cols}&times;{atlas.rowsCount} Sheet &amp; Slice
              </button>
              <button
                type="button"
                onClick={() => sheetUploadRef.current?.click()}
                className="w-full py-1.5 rounded bg-[#18181B] border border-white/[0.1] text-xs text-zinc-200 hover:text-white cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Existing Sheet to Slice</span>
              </button>
            </div>
          )}

          {/* Global Locks (Always Editable) */}
          <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
            <label className="block space-y-1 text-[10px] text-zinc-400">
              <span>Character &amp; Outfit Lock</span>
              <textarea
                rows={3}
                value={atlas.characterPrompt}
                onChange={(e) => setAtlas((p) => ({ ...p, characterPrompt: e.target.value }))}
                className="w-full rounded bg-[#09090B] border border-white/[0.08] px-2 py-1.5 text-[11px] text-zinc-200 focus:outline-none"
              />
            </label>
            <label className="block space-y-1 text-[10px] text-zinc-400">
              <span>Camera &amp; Framing Lock</span>
              <input
                type="text"
                value={atlas.cameraPrompt}
                onChange={(e) => setAtlas((p) => ({ ...p, cameraPrompt: e.target.value }))}
                className="w-full rounded bg-[#09090B] border border-white/[0.08] px-2 py-1 text-[11px] text-zinc-200 focus:outline-none"
              />
            </label>
            <label className="block space-y-1 text-[10px] text-zinc-400">
              <span>Avoid / Negative Prompt</span>
              <textarea
                rows={2}
                value={atlas.negativePrompt}
                onChange={(e) => setAtlas((p) => ({ ...p, negativePrompt: e.target.value }))}
                className="w-full rounded bg-[#09090B] border border-white/[0.08] px-2 py-1.5 text-[11px] text-zinc-200 focus:outline-none"
              />
            </label>
          </div>
        </div>

        {/* Batch Control Footer */}
        <div className="p-3 border-t border-white/[0.08] space-y-2">
          {batchRunning ? (
            <div className="space-y-1.5">
              <div className="text-[11px] text-sky-300 font-medium truncate">
                {batchProgress || "Rendering frames..."}
              </div>
              <button
                type="button"
                onClick={() => {
                  cancelBatchRef.current = true;
                }}
                className="w-full py-2 rounded-md bg-red-950/80 border border-red-700/60 text-xs font-medium text-red-200 hover:bg-red-900 cursor-pointer"
              >
                Pause / Stop Batch
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => void handleRunBatch(activePreviewRow)}
                className="py-2 px-2 rounded-md bg-[#18181B] border border-white/[0.12] text-[11px] font-medium text-zinc-100 hover:bg-zinc-800 cursor-pointer"
              >
                Render Row {activePreviewRow + 1}
              </button>
              <button
                type="button"
                onClick={() => void handleRunBatch()}
                className="py-2 px-2 rounded-md bg-zinc-100 text-zinc-950 text-[11px] font-semibold hover:bg-zinc-200 cursor-pointer flex items-center justify-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Batch All Empty</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Center Interactive Sprite Matrix */}
      <div className="flex-1 flex flex-col overflow-hidden bg-[#09090B]">
        {/* Top Matrix Action Bar */}
        <div className="h-10 px-4 border-b border-white/[0.07] bg-[#111214]/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
              <Grid2x2 className="w-3.5 h-3.5 text-zinc-400" />
              <span>
                {atlas.cols}&times;{atlas.rowsCount} Sprite Matrix
              </span>
            </span>
            <span className="font-mono text-[11px] tabular-nums text-zinc-500">
              Sheet: {atlas.cols * atlas.cellSize}&times;{atlas.rowsCount * atlas.cellSize}px
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleAlignBaselines()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#18181B] border border-white/[0.1] text-[11px] text-zinc-200 hover:text-white cursor-pointer"
            >
              <AlignVerticalJustifyEnd className="w-3.5 h-3.5" />
              <span>Align Foot Baselines</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSaveAtlasRecipe(
                  {
                    cols: atlas.cols,
                    rowsCount: atlas.rowsCount,
                    cellSize: atlas.cellSize,
                    characterPrompt: atlas.characterPrompt,
                    outfitPrompt: atlas.outfitPrompt,
                    cameraPrompt: atlas.cameraPrompt,
                    stylePrompt: atlas.stylePrompt,
                    negativePrompt: atlas.negativePrompt,
                    rowSpecs: atlas.rowSpecs,
                  },
                  atlas.negativePrompt
                );
                onNotify("Saved Atlas recipe to active project");
              }}
              className="px-2.5 py-1 rounded bg-[#18181B] border border-white/[0.1] text-[11px] text-zinc-300 hover:text-white cursor-pointer"
            >
              Save Recipe
            </button>
          </div>
        </div>

        {/* Grid Matrix Scroll View */}
        <div className="flex-1 overflow-auto p-4 space-y-3">
          {atlas.rowSpecs.map((rowSpec) => {
            const rowCells = atlas.cells.filter((c) => c.row === rowSpec.index);
            const isActiveRow = activePreviewRow === rowSpec.index;
            return (
              <div
                key={rowSpec.index}
                className={`rounded-lg border p-2.5 transition-colors ${
                  isActiveRow
                    ? "bg-[#111214] border-white/20"
                    : "bg-[#111214]/60 border-white/[0.06]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActivePreviewRow(rowSpec.index)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer"
                    >
                      <ChevronRight
                        className={`w-3.5 h-3.5 transition-transform ${
                          isActiveRow ? "rotate-90 text-sky-400" : "text-zinc-500"
                        }`}
                      />
                      <span className="font-mono text-[11px] text-zinc-500">
                        R{rowSpec.index + 1}
                      </span>
                    </button>
                    <input
                      type="text"
                      value={rowSpec.name}
                      onChange={(e) => {
                        const name = e.target.value;
                        setAtlas((p) => ({
                          ...p,
                          rowSpecs: p.rowSpecs.map((r) =>
                            r.index === rowSpec.index ? { ...r, name } : r
                          ),
                        }));
                      }}
                      className="bg-transparent border-b border-transparent hover:border-white/15 focus:border-white/30 text-xs font-medium text-zinc-100 px-1 py-0.5 focus:outline-none w-36"
                    />
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rowSpec.loop}
                        onChange={(e) =>
                          setAtlas((p) => ({
                            ...p,
                            rowSpecs: p.rowSpecs.map((r) =>
                              r.index === rowSpec.index
                                ? { ...r, loop: e.target.checked }
                                : r
                            ),
                          }))
                        }
                        className="accent-zinc-100"
                      />
                      <span>Loop</span>
                    </label>
                    <label className="inline-flex items-center gap-1 font-mono text-[10px]">
                      <span>FPS</span>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={rowSpec.fps}
                        onChange={(e) =>
                          setAtlas((p) => ({
                            ...p,
                            rowSpecs: p.rowSpecs.map((r) =>
                              r.index === rowSpec.index
                                ? { ...r, fps: Math.max(1, Math.min(30, Number(e.target.value) || 8)) }
                                : r
                            ),
                          }))
                        }
                        className="w-10 bg-[#09090B] border border-white/[0.1] rounded px-1 py-0.5 text-zinc-200"
                      />
                    </label>
                  </div>
                </div>

                {/* Cells in Row */}
                <div
                  className="grid gap-2"
                  style={{
                    gridTemplateColumns: `repeat(${atlas.cols}, minmax(68px, 1fr))`,
                  }}
                >
                  {rowCells.map((cell) => {
                    const selected =
                      selectedCellCoord.row === cell.row &&
                      selectedCellCoord.col === cell.col;
                    return (
                      <div
                        key={`${cell.row}-${cell.col}`}
                        onClick={() => {
                          setSelectedCellCoord({ row: cell.row, col: cell.col });
                          setActivePreviewRow(cell.row);
                          setPreviewCol(cell.col);
                        }}
                        className={`group relative aspect-square rounded border overflow-hidden cursor-pointer transition-all canvas-checkerboard flex items-center justify-center ${
                          selected
                            ? "border-sky-400 ring-1 ring-sky-400/50"
                            : "border-white/[0.08] hover:border-white/25"
                        }`}
                      >
                        {cell.imageUrl ? (
                          <img
                            src={cell.imageUrl}
                            alt={`Row ${cell.row + 1} Col ${cell.col + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain pointer-events-none"
                            style={{
                              transform: `translate(${(cell.offsetX / atlas.cellSize) * 100}%, ${(cell.offsetY / atlas.cellSize) * 100}%) scale(${cell.scale})`,
                            }}
                          />
                        ) : (
                          <span className="font-mono text-[10px] text-zinc-600">
                            {cell.status === "generating" ? "..." : `${cell.row + 1},${cell.col + 1}`}
                          </span>
                        )}

                        {cell.status === "generating" && (
                          <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                            <div className="w-4 h-4 rounded-full border-2 border-zinc-500 border-t-white animate-spin" />
                          </div>
                        )}
                        {cell.status === "error" && (
                          <div className="absolute inset-x-0 bottom-0 bg-red-950/90 text-[9px] text-red-200 px-1 py-0.5 truncate">
                            Retry
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Live Row Animator + Cell Inspector + Engine Exports */}
      <div className="w-full lg:w-[300px] xl:w-[320px] shrink-0 bg-[#111214] border-l border-white/[0.08] flex flex-col overflow-y-auto p-3.5 space-y-4">
        {/* Live Animation Preview Player */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-100">
              Live Animation ({currentRowSpec?.name || "Row"})
            </span>
            <span className="font-mono text-[10px] tabular-nums text-zinc-400">
              {previewCol + 1}/{atlas.cols} &middot; {currentRowFps} FPS
            </span>
          </div>

          <div className="relative h-44 rounded-lg border border-white/[0.09] canvas-checkerboard flex items-center justify-center overflow-hidden">
            {onionSkin && prevAnimCell?.imageUrl && (
              <img
                src={prevAnimCell.imageUrl}
                alt="Onion skin previous frame"
                className="absolute inset-0 w-full h-full object-contain opacity-25 pointer-events-none"
                style={{
                  transform: `translate(${(prevAnimCell.offsetX / atlas.cellSize) * 100}%, ${(prevAnimCell.offsetY / atlas.cellSize) * 100}%) scale(${prevAnimCell.scale})`,
                }}
              />
            )}
            {currentAnimCell?.imageUrl ? (
              <img
                src={currentAnimCell.imageUrl}
                alt="Live sprite frame"
                className="w-full h-full object-contain pointer-events-none"
                style={{
                  transform: `translate(${(currentAnimCell.offsetX / atlas.cellSize) * 100}%, ${(currentAnimCell.offsetY / atlas.cellSize) * 100}%) scale(${currentAnimCell.scale})`,
                }}
              />
            ) : (
              <span className="text-[11px] text-zinc-500">
                Frame {previewCol + 1} empty
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setPreviewCol((c) => (c - 1 + atlas.cols) % atlas.cols)
                }
                className="p-1.5 rounded bg-[#09090B] border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((v) => !v)}
                className="px-2.5 py-1.5 rounded bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-zinc-200 flex items-center gap-1 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? "Pause" : "Play"}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewCol((c) => (c + 1) % atlas.cols)}
                className="p-1.5 rounded bg-[#09090B] border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <label className="inline-flex items-center gap-1 text-[11px] text-zinc-400 cursor-pointer">
              <input
                type="checkbox"
                checked={onionSkin}
                onChange={(e) => setOnionSkin(e.target.checked)}
                className="accent-zinc-100"
              />
              <span>Onion</span>
            </label>
          </div>
        </div>

        {/* Selected Cell Frame Editor */}
        {selectedCell && (
          <div className="border-t border-white/[0.06] pt-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-zinc-300">
                Cell ({selectedCell.row + 1}, {selectedCell.col + 1}) &middot; {atlas.rowSpecs[selectedCell.row]?.name}
              </span>
              {selectedCell.imageUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setAtlas((p) => ({
                      ...p,
                      cells: p.cells.map((c) =>
                        c.row === selectedCell.row && c.col === selectedCell.col
                          ? { ...c, imageUrl: undefined, status: "empty" }
                          : c
                      ),
                    }))
                  }
                  className="text-zinc-500 hover:text-red-400 cursor-pointer"
                  title="Clear cell"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <textarea
              rows={2}
              value={selectedCell.posePrompt}
              onChange={(e) => {
                const posePrompt = e.target.value;
                setAtlas((p) => ({
                  ...p,
                  cells: p.cells.map((c) =>
                    c.row === selectedCell.row && c.col === selectedCell.col
                      ? { ...c, posePrompt }
                      : c
                  ),
                }));
              }}
              className="w-full rounded bg-[#09090B] border border-white/[0.08] px-2 py-1.5 text-[11px] text-zinc-200 focus:outline-none"
            />

            <div className="grid grid-cols-3 gap-1.5 text-[10px] text-zinc-400">
              <label className="space-y-0.5">
                <span>Offset X</span>
                <input
                  type="number"
                  value={selectedCell.offsetX}
                  onChange={(e) =>
                    setAtlas((p) => ({
                      ...p,
                      cells: p.cells.map((c) =>
                        c.row === selectedCell.row && c.col === selectedCell.col
                          ? { ...c, offsetX: Number(e.target.value) || 0 }
                          : c
                      ),
                    }))
                  }
                  className="w-full rounded bg-[#09090B] border border-white/[0.08] px-1.5 py-1 font-mono text-zinc-200"
                />
              </label>
              <label className="space-y-0.5">
                <span>Offset Y</span>
                <input
                  type="number"
                  value={selectedCell.offsetY}
                  onChange={(e) =>
                    setAtlas((p) => ({
                      ...p,
                      cells: p.cells.map((c) =>
                        c.row === selectedCell.row && c.col === selectedCell.col
                          ? { ...c, offsetY: Number(e.target.value) || 0 }
                          : c
                      ),
                    }))
                  }
                  className="w-full rounded bg-[#09090B] border border-white/[0.08] px-1.5 py-1 font-mono text-zinc-200"
                />
              </label>
              <label className="space-y-0.5">
                <span>Scale</span>
                <input
                  type="number"
                  step={0.05}
                  min={0.3}
                  max={2.5}
                  value={selectedCell.scale}
                  onChange={(e) =>
                    setAtlas((p) => ({
                      ...p,
                      cells: p.cells.map((c) =>
                        c.row === selectedCell.row && c.col === selectedCell.col
                          ? { ...c, scale: Number(e.target.value) || 1 }
                          : c
                      ),
                    }))
                  }
                  className="w-full rounded bg-[#09090B] border border-white/[0.08] px-1.5 py-1 font-mono text-zinc-200"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={selectedCell.status === "generating"}
                onClick={() => void generateSingleCellFrame(selectedCell.row, selectedCell.col)}
                className="py-1.5 px-2 rounded bg-zinc-100 text-zinc-950 text-[11px] font-semibold hover:bg-zinc-200 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <RefreshCw className={`w-3 h-3 ${selectedCell.status === "generating" ? "animate-spin" : ""}`} />
                <span>{selectedCell.imageUrl ? "Re-Roll Cell" : "Render Cell"}</span>
              </button>

              <input
                ref={cellUploadRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onload = () => {
                    const url = String(r.result || "");
                    if (url) {
                      void normalizeSingleFrameImage(url, atlas.cellSize, true).then((n) => {
                        setAtlas((p) => ({
                          ...p,
                          cells: p.cells.map((c) =>
                            c.row === selectedCell.row && c.col === selectedCell.col
                              ? { ...c, imageUrl: n.imageUrl, bbox: n.bbox, status: "ready" }
                              : c
                          ),
                        }));
                      });
                    }
                  };
                  r.readAsDataURL(f);
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => cellUploadRef.current?.click()}
                className="py-1.5 px-2 rounded bg-[#18181B] border border-white/[0.1] text-[11px] text-zinc-200 hover:text-white flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Replace Frame</span>
              </button>
            </div>

            {selectedCell.imageUrl && (
              <button
                type="button"
                onClick={() =>
                  onVectorizeCellToCanvas(
                    selectedCell.imageUrl!,
                    `${atlas.rowSpecs[selectedCell.row]?.name || "Pose"} ${selectedCell.col + 1}`
                  )
                }
                className="w-full py-1.5 px-2 rounded bg-[#09090B] border border-white/[0.09] text-[11px] text-zinc-200 hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Trace Frame to Inkscape SVG Canvas</span>
              </button>
            )}
          </div>
        )}

        {/* Sprite Atlas Game Exports */}
        <div className="border-t border-white/[0.06] pt-3 space-y-2">
          <span className="block text-[11px] font-medium text-zinc-400">
            Atlas Exports (Engine Ready)
          </span>
          <button
            type="button"
            disabled={readyCount === 0}
            onClick={() =>
              exportCompleteAtlasBundle(projectTitle, atlas)
                .then(() => onNotify("Exported PNG Atlas + Phaser JSON + Godot .tres"))
                .catch(() => onError("Atlas export failed"))
            }
            className="w-full py-2 px-3 rounded-md bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-zinc-200 disabled:opacity-40 flex items-center justify-between cursor-pointer"
          >
            <span>Download Full Bundle (PNG + JSON + .tres)</span>
            <Download className="w-3.5 h-3.5" />
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                downloadFile(
                  generatePhaserTexturePackerJson(projectTitle, atlas),
                  `${slugifyFilename(projectTitle)}-phaser.json`,
                  "application/json"
                );
                onNotify("Exported Phaser 3 TexturePacker JSON");
              }}
              className="py-1.5 px-2 rounded bg-[#09090B] border border-white/[0.09] text-[11px] text-zinc-300 hover:text-white cursor-pointer"
            >
              Phaser JSON
            </button>
            <button
              type="button"
              onClick={() => {
                downloadFile(
                  generateGodotSpriteFramesTres(projectTitle, atlas),
                  `${slugifyFilename(projectTitle)}-spriteframes.tres`,
                  "text/plain"
                );
                onNotify("Exported Godot 4 SpriteFrames .tres");
              }}
              className="py-1.5 px-2 rounded bg-[#09090B] border border-white/[0.09] text-[11px] text-zinc-300 hover:text-white cursor-pointer"
            >
              Godot 4 .tres
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
