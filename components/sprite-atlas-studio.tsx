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

function buildInitialCells(
  recipe: AtlasRecipe,
  prevCells: AtlasCell[] = []
): AtlasCell[] {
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

  const [mobileSection, setMobileSection] = useState<"blueprint" | "matrix" | "player">(
    "matrix"
  );
  const [isParsing, setIsParsing] = useState(false);
  const [selectedCellCoord, setSelectedCellCoord] = useState<{
    row: number;
    col: number;
  }>({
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

  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = Math.max(33, Math.round(1000 / Math.max(1, currentRowFps)));
    const timer = setInterval(() => {
      setPreviewCol((prev) => (prev + 1) % Math.max(1, atlas.cols));
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isPlaying, currentRowFps, atlas.cols]);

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
    <div className="flex-1 h-full flex flex-col lg:flex-row bg-[var(--md-surface)] overflow-hidden">
      {/* Mobile / Tablet M3 Sub-Navigation Strip (< lg) */}
      <div className="lg:hidden px-3 py-2 bg-[var(--md-surface-low)] border-b border-[var(--md-outline-variant)] shrink-0">
        <div className="grid grid-cols-3 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-full p-1 gap-1">
          {[
            { id: "blueprint" as const, label: "Blueprint" },
            { id: "matrix" as const, label: `Matrix (${readyCount}/${atlas.cells.length})` },
            { id: "player" as const, label: "Play & Export" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMobileSection(t.id)}
              className={`min-h-[38px] rounded-full text-xs font-medium transition-colors cursor-pointer ${
                mobileSection === t.id
                  ? "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]"
                  : "text-[var(--md-on-surface-variant)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Left Atlas Planner & Blueprint Column */}
      <div
        className={`${
          mobileSection === "blueprint" ? "flex" : "hidden lg:flex"
        } w-full lg:w-[348px] xl:w-[376px] shrink-0 flex-1 lg:flex-none bg-[var(--md-surface-low)] border-r border-[var(--md-outline-variant)] flex-col overflow-hidden`}
      >
        <div className="p-3.5 border-b border-[var(--md-outline-variant)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--md-on-surface)]">
              Switchable Atlas Mode
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--md-on-surface-variant)]">
              {readyCount}/{atlas.cells.length} ready
            </span>
          </div>
          <div className="grid grid-cols-3 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-full p-1 gap-0.5">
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
                className={`min-h-[34px] lg:min-h-[28px] text-[11px] font-medium rounded-full transition-colors cursor-pointer ${
                  atlas.generationMode === m.id
                    ? "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]"
                    : "text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                Any Prompt / Structured Sheet Spec
              </label>
              <button
                type="button"
                disabled={isParsing || !rawPrompt.trim()}
                onClick={handleParsePrompt}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{isParsing ? "Parsing..." : "Parse Plan"}</span>
              </button>
            </div>
            <textarea
              rows={4}
              value={rawPrompt}
              onChange={(e) => setRawPrompt(e.target.value)}
              placeholder="Paste any format: 8x8 spec with Row 1 IDLE..., Markdown table, bullet list, or plain character + actions prose..."
              className="w-full rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] focus:border-[var(--md-primary)] px-3 py-2 text-xs leading-relaxed text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 focus:outline-none resize-y"
            />
            {atlas.parseNotes && (
              <p className="text-[11px] text-[var(--md-on-surface-variant)] leading-snug">
                {atlas.parseNotes}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--md-outline-variant)]">
            <label className="space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
              <span>Columns</span>
              <input
                type="number"
                min={1}
                max={12}
                value={atlas.cols}
                onChange={(e) =>
                  handleDimensionChange(Number(e.target.value) || 4, atlas.rowsCount)
                }
                className="w-full min-h-[38px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-1 font-mono text-xs text-[var(--md-on-surface)]"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
              <span>Rows</span>
              <input
                type="number"
                min={1}
                max={12}
                value={atlas.rowsCount}
                onChange={(e) =>
                  handleDimensionChange(atlas.cols, Number(e.target.value) || 4)
                }
                className="w-full min-h-[38px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-1 font-mono text-xs text-[var(--md-on-surface)]"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
              <span>Cell px</span>
              <select
                value={atlas.cellSize}
                onChange={(e) =>
                  setAtlas((p) => ({ ...p, cellSize: Number(e.target.value) }))
                }
                className="w-full min-h-[38px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2 py-1 font-mono text-xs text-[var(--md-on-surface)]"
              >
                {[64, 128, 192, 256, 384, 512].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
            <span>Sprite Frame Engine (Raster recommended)</span>
            <select
              value={selectedModelId}
              onChange={(e) => onSelectModelId(e.target.value)}
              className="w-full min-h-[40px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--md-on-surface)]"
            >
              {providers.map((p) => (
                <option key={p.id} value={p.id} disabled={!p.available}>
                  {p.name} ({p.available ? p.pipelineKind : "Unavailable"})
                </option>
              ))}
            </select>
          </label>

          {atlas.generationMode === "anchor-batch" && (
            <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-on-surface)]">
                  <Lock className="w-3.5 h-3.5 text-[var(--md-primary)]" />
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
                        void normalizeSingleFrameImage(url, atlas.cellSize, true).then(
                          (n) => {
                            setAtlas((p) => ({ ...p, anchorImageUrl: n.imageUrl }));
                          }
                        );
                      }
                    };
                    r.readAsDataURL(f);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => anchorInputRef.current?.click()}
                  className="text-xs font-medium text-[var(--md-primary)] cursor-pointer"
                >
                  Upload Ref
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-xl border border-[var(--md-outline-variant)] canvas-checkerboard shrink-0 flex items-center justify-center overflow-hidden">
                  {atlas.anchorImageUrl ? (
                    <img
                      src={atlas.anchorImageUrl}
                      alt="Character anchor"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-[var(--md-on-surface-variant)] text-center px-1">
                      No Anchor
                    </span>
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={batchRunning}
                      onClick={() => void handleGenerateAnchor()}
                      className="flex-1 min-h-[36px] px-3 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-medium cursor-pointer disabled:opacity-40"
                    >
                      {atlas.anchorImageUrl ? "Re-Roll Anchor" : "Create Anchor"}
                    </button>
                    {atlas.anchorImageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setAtlas((p) => ({ ...p, anchorImageUrl: undefined }))
                        }
                        className="px-2.5 min-h-[36px] rounded-full text-xs text-[var(--md-error)] hover:bg-[var(--md-error-container)]/40 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <label className="block space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
                    <div className="flex justify-between">
                      <span>Pose Freedom (img2img)</span>
                      <span className="font-mono tabular-nums text-[var(--md-on-surface)]">
                        {denoisingStrength.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={0.82}
                      step={0.02}
                      value={denoisingStrength}
                      onChange={(e) => setDenoisingStrength(Number(e.target.value))}
                      className="w-full m3-slider"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {atlas.generationMode === "single-shot" && (
            <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] p-3 space-y-2">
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
                className="w-full min-h-[42px] rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                Generate Full {atlas.cols}&times;{atlas.rowsCount} Sheet &amp; Slice
              </button>
              <button
                type="button"
                onClick={() => sheetUploadRef.current?.click()}
                className="w-full min-h-[42px] rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-medium cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Existing Sheet to Slice</span>
              </button>
            </div>
          )}

          <div className="space-y-2.5 border-t border-[var(--md-outline-variant)] pt-3">
            <label className="block space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
              <span>Character &amp; Outfit Lock</span>
              <textarea
                rows={3}
                value={atlas.characterPrompt}
                onChange={(e) =>
                  setAtlas((p) => ({ ...p, characterPrompt: e.target.value }))
                }
                className="w-full rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-2 text-xs text-[var(--md-on-surface)] focus:outline-none"
              />
            </label>
            <label className="block space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
              <span>Camera &amp; Framing Lock</span>
              <input
                type="text"
                value={atlas.cameraPrompt}
                onChange={(e) =>
                  setAtlas((p) => ({ ...p, cameraPrompt: e.target.value }))
                }
                className="w-full min-h-[38px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--md-on-surface)] focus:outline-none"
              />
            </label>
            <label className="block space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
              <span>Avoid / Negative Prompt</span>
              <textarea
                rows={2}
                value={atlas.negativePrompt}
                onChange={(e) =>
                  setAtlas((p) => ({ ...p, negativePrompt: e.target.value }))
                }
                className="w-full rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-2 text-xs text-[var(--md-on-surface)] focus:outline-none"
              />
            </label>
          </div>
        </div>

        {/* Batch Control Footer */}
        <div className="p-3.5 border-t border-[var(--md-outline-variant)] space-y-2 bg-[var(--md-surface-low)]">
          {batchRunning ? (
            <div className="space-y-2">
              <div className="text-xs text-[var(--md-primary)] font-medium truncate">
                {batchProgress || "Rendering frames..."}
              </div>
              <button
                type="button"
                onClick={() => {
                  cancelBatchRef.current = true;
                }}
                className="w-full min-h-[42px] rounded-full bg-[var(--md-error-container)] text-[var(--md-on-error-container)] text-xs font-semibold cursor-pointer"
              >
                Pause / Stop Batch
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleRunBatch(activePreviewRow)}
                className="min-h-[42px] px-3 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-semibold cursor-pointer"
              >
                Render Row {activePreviewRow + 1}
              </button>
              <button
                type="button"
                onClick={() => void handleRunBatch()}
                className="min-h-[42px] px-3 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                <span>Batch Empty</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Center Interactive Sprite Matrix */}
      <div
        className={`${
          mobileSection === "matrix" ? "flex" : "hidden lg:flex"
        } flex-1 flex-col overflow-hidden bg-[var(--md-surface)]`}
      >
        <div className="min-h-[48px] px-4 py-2 border-b border-[var(--md-outline-variant)] bg-[var(--md-surface-low)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--md-on-surface)]">
              <Grid2x2 className="w-4 h-4 text-[var(--md-primary)]" />
              <span>
                {atlas.cols}&times;{atlas.rowsCount} Sprite Matrix
              </span>
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--md-on-surface-variant)]">
              {atlas.cols * atlas.cellSize}&times;{atlas.rowsCount * atlas.cellSize}px
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleAlignBaselines()}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-medium cursor-pointer"
            >
              <AlignVerticalJustifyEnd className="w-3.5 h-3.5" />
              <span>Align Baselines</span>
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
              className="min-h-[36px] px-3.5 rounded-full border border-[var(--md-outline-variant)] bg-[var(--md-surface-lowest)] text-xs font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
            >
              Save Recipe
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-3.5 sm:p-4 space-y-3">
          {atlas.rowSpecs.map((rowSpec) => {
            const rowCells = atlas.cells.filter((c) => c.row === rowSpec.index);
            const isActiveRow = activePreviewRow === rowSpec.index;
            return (
              <div
                key={rowSpec.index}
                className={`rounded-2xl border p-3 transition-colors ${
                  isActiveRow
                    ? "bg-[var(--md-surface-container)] border-[var(--md-primary)]/45"
                    : "bg-[var(--md-surface-low)] border-[var(--md-outline-variant)]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActivePreviewRow(rowSpec.index)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--md-on-surface)] cursor-pointer"
                    >
                      <ChevronRight
                        className={`w-4 h-4 transition-transform ${
                          isActiveRow
                            ? "rotate-90 text-[var(--md-primary)]"
                            : "text-[var(--md-on-surface-variant)]"
                        }`}
                      />
                      <span className="font-mono text-[11px] text-[var(--md-on-surface-variant)]">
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
                      className="bg-transparent border-b border-transparent hover:border-[var(--md-outline-variant)] focus:border-[var(--md-primary)] text-xs font-semibold text-[var(--md-on-surface)] px-1 py-0.5 focus:outline-none w-32 sm:w-40"
                    />
                  </div>

                  <div className="flex items-center gap-3 text-xs text-[var(--md-on-surface-variant)]">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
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
                        className="accent-[var(--md-primary)] w-4 h-4"
                      />
                      <span>Loop</span>
                    </label>
                    <label className="inline-flex items-center gap-1 font-mono text-[11px]">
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
                                ? {
                                    ...r,
                                    fps: Math.max(
                                      1,
                                      Math.min(30, Number(e.target.value) || 8)
                                    ),
                                  }
                                : r
                            ),
                          }))
                        }
                        className="w-11 bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-lg px-1.5 py-0.5 text-[var(--md-on-surface)]"
                      />
                    </label>
                  </div>
                </div>

                <div className="overflow-x-auto pb-1">
                  <div
                    className="grid gap-2 min-w-max sm:min-w-0"
                    style={{
                      gridTemplateColumns: `repeat(${atlas.cols}, minmax(60px, 1fr))`,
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
                          className={`group relative aspect-square rounded-xl border overflow-hidden cursor-pointer transition-all canvas-checkerboard flex items-center justify-center ${
                            selected
                              ? "border-[var(--md-primary)] ring-2 ring-[var(--md-primary)]/40"
                              : "border-[var(--md-outline-variant)] hover:border-[var(--md-outline)]"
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
                            <span className="font-mono text-[11px] tabular-nums text-[var(--md-on-surface-variant)]/70">
                              {cell.status === "generating"
                                ? "..."
                                : `${cell.row + 1},${cell.col + 1}`}
                            </span>
                          )}

                          {cell.status === "generating" && (
                            <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                              <div className="w-5 h-5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                            </div>
                          )}
                          {cell.status === "error" && (
                            <div className="absolute inset-x-0 bottom-0 bg-[var(--md-error-container)] text-[10px] text-[var(--md-on-error-container)] px-1.5 py-0.5 truncate">
                              Retry
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Live Row Animator + Cell Inspector + Engine Exports */}
      <div
        className={`${
          mobileSection === "player" ? "flex" : "hidden lg:flex"
        } w-full lg:w-[312px] xl:w-[332px] shrink-0 flex-1 lg:flex-none bg-[var(--md-surface-low)] border-l border-[var(--md-outline-variant)] flex-col overflow-y-auto p-3.5 space-y-4`}
      >
        {/* Live Animation Preview Player */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--md-on-surface)]">
              Live Animation ({currentRowSpec?.name || "Row"})
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--md-on-surface-variant)]">
              {previewCol + 1}/{atlas.cols} &middot; {currentRowFps} FPS
            </span>
          </div>

          <div className="relative h-48 rounded-2xl border border-[var(--md-outline-variant)] canvas-checkerboard flex items-center justify-center overflow-hidden">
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
              <span className="text-xs text-[var(--md-on-surface-variant)]">
                Frame {previewCol + 1} empty
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setPreviewCol((c) => (c - 1 + atlas.cols) % atlas.cols)
                }
                aria-label="Previous frame"
                className="w-10 h-10 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] text-[var(--md-on-surface)] flex items-center justify-center cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((v) => !v)}
                className="min-h-[40px] px-4 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>{isPlaying ? "Pause" : "Play"}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewCol((c) => (c + 1) % atlas.cols)}
                aria-label="Next frame"
                className="w-10 h-10 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] text-[var(--md-on-surface)] flex items-center justify-center cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--md-on-surface)] cursor-pointer">
              <input
                type="checkbox"
                checked={onionSkin}
                onChange={(e) => setOnionSkin(e.target.checked)}
                className="accent-[var(--md-primary)] w-4 h-4"
              />
              <span>Onion</span>
            </label>
          </div>
        </div>

        {/* Selected Cell Inspector */}
        {selectedCell && (
          <div className="border-t border-[var(--md-outline-variant)] pt-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--md-on-surface)]">
                Cell ({selectedCell.row + 1}, {selectedCell.col + 1}) &middot;{" "}
                {atlas.rowSpecs[selectedCell.row]?.name}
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
                  className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] cursor-pointer"
                  title="Clear cell"
                >
                  <Trash2 className="w-4 h-4" />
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
              className="w-full rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-2 text-xs text-[var(--md-on-surface)] focus:outline-none"
            />

            <div className="grid grid-cols-3 gap-1.5 text-[11px] text-[var(--md-on-surface-variant)]">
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
                  className="w-full min-h-[36px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2 py-1 font-mono text-[var(--md-on-surface)]"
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
                  className="w-full min-h-[36px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2 py-1 font-mono text-[var(--md-on-surface)]"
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
                  className="w-full min-h-[36px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2 py-1 font-mono text-[var(--md-on-surface)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={selectedCell.status === "generating"}
                onClick={() =>
                  void generateSingleCellFrame(selectedCell.row, selectedCell.col)
                }
                className="min-h-[40px] px-3 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    selectedCell.status === "generating" ? "animate-spin" : ""
                  }`}
                />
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
                      void normalizeSingleFrameImage(url, atlas.cellSize, true).then(
                        (n) => {
                          setAtlas((p) => ({
                            ...p,
                            cells: p.cells.map((c) =>
                              c.row === selectedCell.row && c.col === selectedCell.col
                                ? {
                                    ...c,
                                    imageUrl: n.imageUrl,
                                    bbox: n.bbox,
                                    status: "ready",
                                  }
                                : c
                            ),
                          }));
                        }
                      );
                    }
                  };
                  r.readAsDataURL(f);
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => cellUploadRef.current?.click()}
                className="min-h-[40px] px-3 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Replace Frame</span>
              </button>
            </div>

            {selectedCell.imageUrl && (
              <button
                type="button"
                onClick={() =>
                  onVectorizeCellToCanvas(
                    selectedCell.imageUrl!,
                    `${atlas.rowSpecs[selectedCell.row]?.name || "Pose"} ${
                      selectedCell.col + 1
                    }`
                  )
                }
                className="w-full min-h-[40px] px-3 rounded-full border border-[var(--md-outline-variant)] bg-[var(--md-surface-lowest)] text-xs font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Trace Frame to SVG Canvas</span>
              </button>
            )}
          </div>
        )}

        {/* Engine Exports */}
        <div className="border-t border-[var(--md-outline-variant)] pt-3 space-y-2.5">
          <span className="block text-[11px] font-medium text-[var(--md-on-surface-variant)]">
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
            className="w-full min-h-[44px] px-4 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold hover:opacity-95 disabled:opacity-40 flex items-center justify-between cursor-pointer"
          >
            <span>Download Full Bundle (PNG + JSON + .tres)</span>
            <Download className="w-4 h-4 shrink-0" />
          </button>

          <div className="grid grid-cols-2 gap-2">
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
              className="min-h-[40px] px-3 rounded-xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] text-xs font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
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
              className="min-h-[40px] px-3 rounded-xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] text-xs font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
            >
              Godot 4 .tres
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
