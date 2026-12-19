"use client";

import React, { useState, useRef } from "react";
import {
  Sparkles,
  Upload,
  SlidersHorizontal,
  Wand2,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  X,
  Grid2x2,
} from "lucide-react";
import type {
  AIProviderOption,
  FocusMode,
  TraceSettings,
} from "@/lib/vector-types";

interface GeneratorSidebarProps {
  providers: AIProviderOption[];
  selectedModelId: string;
  onSelectModelId: (id: string) => void;
  focusMode: FocusMode;
  onChangeFocusMode: (mode: FocusMode) => void;
  prompt: string;
  onChangePrompt: (prompt: string) => void;
  negativePrompt: string;
  onChangeNegativePrompt: (neg: string) => void;
  aspectRatio: string;
  onChangeAspectRatio: (ar: string) => void;
  transparentBg: boolean;
  onChangeTransparentBg: (v: boolean) => void;
  nativeSvgLayering: boolean;
  onChangeNativeSvgLayering: (v: boolean) => void;
  styleBias: string;
  onChangeStyleBias: (s: string) => void;
  traceSettings: TraceSettings;
  onChangeTraceSettings: (next: TraceSettings) => void;
  hasSourceImage: boolean;
  onGenerate: () => void;
  onUploadAndTrace: (base64: string, mime: string) => void;
  onImportSvgText: (svgText: string, fileName: string) => void;
  onOpenAtlasWithPrompt: () => void;
  onReTrace: () => void;
  onEnhancePrompt: () => Promise<void>;
  isGenerating: boolean;
  isReTracing: boolean;
  isEnhancing: boolean;
}

const ASPECT_RATIOS = ["1:1", "4:3", "3:4", "16:9", "9:16"];

const OPTIONAL_STYLES = [
  { id: "none", label: "None (Pure User Prompt)" },
  { id: "clean cel shading, sharp vector linework", label: "Clean Cel-Shaded Vector" },
  { id: "flat geometric minimalism, solid crisp fills", label: "Flat Geometric" },
  { id: "isometric 2.5D game asset, crisp shadows", label: "Isometric 2.5D Game Asset" },
  { id: "pixel-crisp 2D sprite silhouette", label: "2D Sprite Silhouette" },
];

export function GeneratorSidebar({
  providers,
  selectedModelId,
  onSelectModelId,
  focusMode,
  onChangeFocusMode,
  prompt,
  onChangePrompt,
  negativePrompt,
  onChangeNegativePrompt,
  aspectRatio,
  onChangeAspectRatio,
  transparentBg,
  onChangeTransparentBg,
  nativeSvgLayering,
  onChangeNativeSvgLayering,
  styleBias,
  onChangeStyleBias,
  traceSettings,
  onChangeTraceSettings,
  hasSourceImage,
  onGenerate,
  onUploadAndTrace,
  onImportSvgText,
  onOpenAtlasWithPrompt,
  onReTrace,
  onEnhancePrompt,
  isGenerating,
  isReTracing,
  isEnhancing,
}: GeneratorSidebarProps) {
  const [inputTab, setInputTab] = useState<"prompt" | "upload">("prompt");
  const [traceSectionOpen, setTraceSectionOpen] = useState(true);
  const [advancedPromptOpen, setAdvancedPromptOpen] = useState(false);
  const [uploadPreview, setUploadPreview] = useState<{
    dataUrl: string;
    mime: string;
    name: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedProvider =
    providers.find((p) => p.id === selectedModelId) || providers[0];
  const looksLikeSpriteSheet =
    /\b(sprite\s*sheet|sprite\s*atlas|columns?\s*[×x]\s*rows?|row\s*1|idle.*walk|frames?)\b/i.test(
      prompt
    );

  const handleFile = (file: File) => {
    const isSvg =
      file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg");
    if (isSvg) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        if (text) {
          onImportSvgText(text, file.name);
        }
      };
      reader.readAsText(file);
      return;
    }

    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      if (dataUrl) {
        setUploadPreview({ dataUrl, mime: file.type, name: file.name });
      }
    };
    reader.readAsDataURL(file);
  };

  const updateTrace = <K extends keyof TraceSettings>(
    key: K,
    val: TraceSettings[K]
  ) => {
    onChangeTraceSettings({ ...traceSettings, [key]: val });
  };

  return (
    <aside className="w-full lg:w-[304px] xl:w-[328px] shrink-0 h-full bg-[var(--md-surface-low)] border-r border-[var(--md-outline-variant)] flex flex-col overflow-hidden">
      {/* M3 Segmented Mode Switch */}
      <div className="p-3 border-b border-[var(--md-outline-variant)]">
        <div className="grid grid-cols-2 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-full p-1 gap-1">
          <button
            type="button"
            onClick={() => setInputTab("prompt")}
            className={`min-h-[38px] lg:min-h-[32px] text-xs font-medium rounded-full flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              inputTab === "prompt"
                ? "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]"
                : "text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Prompt</span>
          </button>
          <button
            type="button"
            onClick={() => setInputTab("upload")}
            className={`min-h-[38px] lg:min-h-[32px] text-xs font-medium rounded-full flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              inputTab === "upload"
                ? "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]"
                : "text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import SVG / Img</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {inputTab === "prompt" ? (
          <>
            {/* Studio Target M3 Filter Chips */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                Studio Target
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeFocusMode("vector")}
                  className={`min-h-[40px] lg:min-h-[34px] px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                    focusMode === "vector"
                      ? "bg-[var(--md-secondary-container)] border-[var(--md-primary)]/40 text-[var(--md-on-secondary-container)]"
                      : "bg-[var(--md-surface-lowest)] border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
                  }`}
                >
                  Vector &amp; SVG
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFocusMode("game-asset")}
                  className={`min-h-[40px] lg:min-h-[34px] px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                    focusMode === "game-asset"
                      ? "bg-[var(--md-secondary-container)] border-[var(--md-primary)]/40 text-[var(--md-on-secondary-container)]"
                      : "bg-[var(--md-surface-lowest)] border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
                  }`}
                >
                  2D Game Asset
                </button>
              </div>
            </div>

            {/* Prompt M3 TextField */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                  Prompt (Unmodified by Default)
                </label>
                <button
                  type="button"
                  disabled={!prompt.trim() || isEnhancing}
                  onClick={onEnhancePrompt}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium text-[var(--md-primary)] hover:bg-[var(--md-primary-container)]/50 disabled:opacity-40 cursor-pointer"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>{isEnhancing ? "Refining..." : "Refine"}</span>
                </button>
              </div>
              <textarea
                value={prompt}
                onChange={(e) => onChangePrompt(e.target.value)}
                rows={4}
                placeholder="Describe any illustration, icon, character, or paste a sprite sheet spec..."
                className="w-full rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] focus:border-[var(--md-primary)] px-3 py-2.5 text-xs leading-relaxed text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 focus:outline-none resize-y"
              />
              {looksLikeSpriteSheet && (
                <button
                  type="button"
                  onClick={onOpenAtlasWithPrompt}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer"
                >
                  <Grid2x2 className="w-4 h-4" />
                  <span>Parse &amp; Build in Sprite Atlas Studio</span>
                </button>
              )}
            </div>

            {/* Avoid / Negative Prompt */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                Avoid / Negative Prompt
              </label>
              <textarea
                value={negativePrompt}
                onChange={(e) => onChangeNegativePrompt(e.target.value)}
                rows={2}
                placeholder="Exclude unwanted traits, grid lines, watermarks, cropped limbs..."
                className="w-full rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] focus:border-[var(--md-primary)] px-3 py-2 text-xs leading-relaxed text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 focus:outline-none resize-y"
              />
            </div>

            {/* AI Engine Selector */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                AI Engine &amp; Pipeline
              </label>
              <select
                value={selectedModelId}
                onChange={(e) => onSelectModelId(e.target.value)}
                className="w-full min-h-[42px] lg:min-h-[38px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] focus:border-[var(--md-primary)] px-3 py-2 text-xs text-[var(--md-on-surface)] focus:outline-none"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id} disabled={!p.available}>
                    {p.name} — {p.available ? p.provider : `Unavailable (${p.provider})`}
                  </option>
                ))}
              </select>
              {selectedProvider && (
                <p className="text-[11px] leading-snug text-[var(--md-on-surface-variant)]">
                  {selectedProvider.available
                    ? selectedProvider.shortDesc
                    : selectedProvider.unavailableReason}
                </p>
              )}
            </div>

            {/* Aspect Ratio & M3 Switches */}
            <div className="space-y-2.5">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                  Aspect Ratio
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {ASPECT_RATIOS.map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      onClick={() => onChangeAspectRatio(ar)}
                      className={`min-h-[36px] lg:min-h-[30px] rounded-lg text-[11px] font-mono tabular-nums border transition-colors cursor-pointer ${
                        aspectRatio === ar
                          ? "bg-[var(--md-primary-container)] border-[var(--md-primary)]/40 text-[var(--md-on-primary-container)] font-semibold"
                          : "bg-[var(--md-surface-lowest)] border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
                      }`}
                    >
                      {ar}
                    </button>
                  ))}
                </div>
              </div>

              <M3SwitchRow
                label="Transparent Background"
                checked={transparentBg}
                onChange={onChangeTransparentBg}
              />

              {selectedProvider?.supportsDirectLayering && (
                <M3SwitchRow
                  label="Native SVG Layering"
                  checked={nativeSvgLayering}
                  onChange={onChangeNativeSvgLayering}
                />
              )}
            </div>

            {/* Optional Style Modifier */}
            <div className="border-t border-[var(--md-outline-variant)] pt-3">
              <button
                type="button"
                onClick={() => setAdvancedPromptOpen((v) => !v)}
                className="w-full min-h-[36px] flex items-center justify-between text-xs font-medium text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] cursor-pointer"
              >
                <span>Optional Style Modifier</span>
                {advancedPromptOpen ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
              {advancedPromptOpen && (
                <div className="mt-2">
                  <select
                    value={styleBias}
                    onChange={(e) => onChangeStyleBias(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-3 py-1.5 text-xs text-[var(--md-on-surface)] focus:outline-none"
                  >
                    {OPTIONAL_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </>
        ) : (
          /* Direct SVG or Raster Upload Dropzone */
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
              className="hidden"
            />

            {!uploadPreview ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFile(file);
                }}
                className="border-2 border-dashed border-[var(--md-outline-variant)] hover:border-[var(--md-primary)] bg-[var(--md-surface-lowest)] rounded-2xl p-6 text-center space-y-2.5 cursor-pointer transition-colors"
              >
                <div className="w-11 h-11 rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center mx-auto">
                  <Upload className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-[var(--md-on-surface)]">
                  Drop SVG, PNG, JPG, or WebP
                </p>
                <p className="text-[11px] leading-relaxed text-[var(--md-on-surface-variant)]">
                  Opens .svg files directly into layers, or vectorizes rasters cleanly via VTracer &amp; SVGO
                </p>
              </div>
            ) : (
              <div className="bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-2xl p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--md-on-surface)] truncate">
                    {uploadPreview.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setUploadPreview(null)}
                    aria-label="Remove file"
                    className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="h-44 rounded-xl canvas-checkerboard overflow-hidden flex items-center justify-center border border-[var(--md-outline-variant)]">
                  <img
                    src={uploadPreview.dataUrl}
                    alt="Upload preview"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() =>
                    onUploadAndTrace(uploadPreview.dataUrl, uploadPreview.mime)
                  }
                  className="w-full min-h-[44px] rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold hover:opacity-95 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isGenerating ? "Vectorizing..." : "Trace to Inkscape SVG"}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Vectorization & Live Re-Trace Section */}
        <div className="border-t border-[var(--md-outline-variant)] pt-3 space-y-3">
          <button
            type="button"
            onClick={() => setTraceSectionOpen((v) => !v)}
            className="w-full min-h-[36px] flex items-center justify-between text-xs font-medium text-[var(--md-on-surface)] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--md-primary)]" />
              <span>Vector Trace &amp; SVGO Tuning</span>
            </span>
            {traceSectionOpen ? (
              <ChevronDown className="w-4 h-4 text-[var(--md-on-surface-variant)]" />
            ) : (
              <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)]" />
            )}
          </button>

          {traceSectionOpen && (
            <div className="space-y-3 rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] p-3">
              <div className="grid grid-cols-2 gap-1.5">
                {(["stacked", "cutout"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateTrace("mode", m)}
                    className={`min-h-[34px] rounded-xl text-[11px] font-medium border transition-colors cursor-pointer ${
                      traceSettings.mode === m
                        ? "bg-[var(--md-primary-container)] border-[var(--md-primary)]/40 text-[var(--md-on-primary-container)]"
                        : "bg-[var(--md-surface-lowest)] border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
                    }`}
                  >
                    {m === "stacked" ? "Stacked" : "Cutout"}
                  </button>
                ))}
              </div>

              <SliderControl
                label="Palette Colors"
                value={traceSettings.numColors}
                min={4}
                max={20}
                onChange={(v) => updateTrace("numColors", v)}
              />
              <SliderControl
                label="Color Precision"
                value={traceSettings.colorPrecision}
                min={3}
                max={8}
                onChange={(v) => updateTrace("colorPrecision", v)}
              />
              <SliderControl
                label="Speckle Filter"
                value={traceSettings.filterSpeckle}
                min={0}
                max={18}
                onChange={(v) => updateTrace("filterSpeckle", v)}
              />
              <SliderControl
                label="Corner Threshold"
                value={traceSettings.cornerThreshold}
                min={15}
                max={120}
                suffix="°"
                onChange={(v) => updateTrace("cornerThreshold", v)}
              />
              <SliderControl
                label="SVGO Simplify"
                value={traceSettings.svgoPrecision}
                min={1}
                max={3}
                onChange={(v) => updateTrace("svgoPrecision", v)}
              />

              <M3SwitchRow
                label="Auto-Isolate Backdrop"
                checked={traceSettings.removeBackground}
                onChange={(v) => updateTrace("removeBackground", v)}
              />

              {hasSourceImage && (
                <button
                  type="button"
                  disabled={isReTracing || isGenerating}
                  onClick={onReTrace}
                  className="w-full min-h-[40px] px-3 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition-all cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isReTracing ? "animate-spin" : ""}`} />
                  <span>{isReTracing ? "Re-Tracing..." : "Re-Trace Without AI Call"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Primary M3 Generate CTA Footer */}
      {inputTab === "prompt" && (
        <div className="p-3.5 border-t border-[var(--md-outline-variant)] bg-[var(--md-surface-low)]">
          <button
            type="button"
            disabled={
              !prompt.trim() ||
              isGenerating ||
              (selectedProvider && !selectedProvider.available)
            }
            onClick={onGenerate}
            className="w-full min-h-[44px] px-5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isGenerating ? "Generating SVG..." : "Generate Inkscape SVG"}</span>
          </button>
        </div>
      )}
    </aside>
  );
}

function M3SwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full min-h-[38px] flex items-center justify-between gap-3 py-1 cursor-pointer text-left"
    >
      <span className="text-xs text-[var(--md-on-surface)]">{label}</span>
      <span
        className={`relative w-10 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
          checked
            ? "bg-[var(--md-primary)]"
            : "bg-[var(--md-surface-highest)] border border-[var(--md-outline)]/50"
        }`}
      >
        <span
          className={`block w-4 h-4 rounded-full transition-transform mt-0.5 ${
            checked
              ? "translate-x-4 bg-[var(--md-on-primary)]"
              : "translate-x-0.5 bg-[var(--md-on-surface-variant)]"
          }`}
        />
      </span>
    </button>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[var(--md-on-surface-variant)]">{label}</span>
        <span className="font-mono tabular-nums text-[var(--md-on-surface)] font-medium">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full m3-slider"
      />
    </div>
  );
}
