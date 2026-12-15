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
  const [uploadPreview, setUploadPreview] = useState<{ dataUrl: string; mime: string; name: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedProvider = providers.find((p) => p.id === selectedModelId) || providers[0];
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

  const updateTrace = <K extends keyof TraceSettings>(key: K, val: TraceSettings[K]) => {
    onChangeTraceSettings({ ...traceSettings, [key]: val });
  };

  return (
    <aside className="w-full lg:w-[290px] xl:w-[316px] shrink-0 h-full bg-[#111214] border-r border-white/[0.08] flex flex-col overflow-hidden">
      {/* Top Mode Switch: AI Prompt vs Import SVG/Image */}
      <div className="p-3 border-b border-white/[0.06]">
        <div className="grid grid-cols-2 bg-[#09090B] border border-white/[0.08] rounded-md p-0.5">
          <button
            type="button"
            onClick={() => setInputTab("prompt")}
            className={`py-1.5 text-xs font-medium rounded-[4px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              inputTab === "prompt"
                ? "bg-[#18181B] text-zinc-100"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Prompt</span>
          </button>
          <button
            type="button"
            onClick={() => setInputTab("upload")}
            className={`py-1.5 text-xs font-medium rounded-[4px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              inputTab === "upload"
                ? "bg-[#18181B] text-zinc-100"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import SVG / Img</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        {inputTab === "prompt" ? (
          <>
            {/* Dual Focus Mode */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-zinc-400">
                Studio Target
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeFocusMode("vector")}
                  className={`py-1.5 px-2 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                    focusMode === "vector"
                      ? "bg-[#18181B] border-white/20 text-zinc-100"
                      : "bg-transparent border-white/[0.06] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Vector &amp; SVG
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFocusMode("game-asset")}
                  className={`py-1.5 px-2 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                    focusMode === "game-asset"
                      ? "bg-[#18181B] border-white/20 text-zinc-100"
                      : "bg-transparent border-white/[0.06] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  2D Game Asset
                </button>
              </div>
            </div>

            {/* Pure Prompt Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-zinc-400">
                  Prompt (Unmodified by Default)
                </label>
                <button
                  type="button"
                  disabled={!prompt.trim() || isEnhancing}
                  onClick={onEnhancePrompt}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 disabled:opacity-40 cursor-pointer"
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
                className="w-full rounded-md bg-[#09090B] border border-white/[0.09] focus:border-white/25 px-2.5 py-2 text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:outline-none resize-y"
              />
              {looksLikeSpriteSheet && (
                <button
                  type="button"
                  onClick={onOpenAtlasWithPrompt}
                  className="w-full py-1.5 px-2.5 rounded-md bg-[#18181B] border border-sky-500/35 text-[11px] font-medium text-sky-300 hover:text-white hover:border-sky-400 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Grid2x2 className="w-3.5 h-3.5" />
                  <span>Parse &amp; Build in Sprite Atlas Studio</span>
                </button>
              )}
            </div>

            {/* Dedicated Avoid / Negative Prompt */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-zinc-400">
                Avoid / Negative Prompt
              </label>
              <textarea
                value={negativePrompt}
                onChange={(e) => onChangeNegativePrompt(e.target.value)}
                rows={2}
                placeholder="Exclude unwanted traits, grid lines, watermarks, cropped limbs..."
                className="w-full rounded-md bg-[#09090B] border border-white/[0.08] focus:border-white/25 px-2.5 py-1.5 text-[11px] leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:outline-none resize-y"
              />
            </div>

            {/* AI Engine Selector */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-zinc-400">
                AI Engine &amp; Pipeline
              </label>
              <select
                value={selectedModelId}
                onChange={(e) => onSelectModelId(e.target.value)}
                className="w-full rounded-md bg-[#09090B] border border-white/[0.09] focus:border-white/25 px-2.5 py-2 text-xs text-zinc-100 focus:outline-none"
              >
                {providers.map((p) => (
                  <option
                    key={p.id}
                    value={p.id}
                    disabled={!p.available}
                    className="bg-[#18181B] text-zinc-100"
                  >
                    {p.name} — {p.available ? p.provider : `Unavailable (${p.provider})`}
                  </option>
                ))}
              </select>
              {selectedProvider && (
                <p className="text-[11px] leading-snug text-zinc-500">
                  {selectedProvider.available
                    ? selectedProvider.shortDesc
                    : selectedProvider.unavailableReason}
                </p>
              )}
            </div>

            {/* Aspect Ratio & Transparency */}
            <div className="space-y-2">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-zinc-400">
                  Aspect Ratio
                </label>
                <div className="grid grid-cols-5 gap-1">
                  {ASPECT_RATIOS.map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      onClick={() => onChangeAspectRatio(ar)}
                      className={`py-1 rounded text-[11px] font-mono tabular-nums border transition-colors cursor-pointer ${
                        aspectRatio === ar
                          ? "bg-[#18181B] border-white/25 text-zinc-100"
                          : "border-white/[0.06] text-zinc-500 hover:text-zinc-300"
                      }`}
                    >
                      {ar}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between py-0.5 cursor-pointer">
                <span className="text-xs text-zinc-300">Transparent Background</span>
                <input
                  type="checkbox"
                  checked={transparentBg}
                  onChange={(e) => onChangeTransparentBg(e.target.checked)}
                  className="accent-zinc-100 w-3.5 h-3.5 cursor-pointer"
                />
              </label>

              {selectedProvider?.supportsDirectLayering && (
                <label className="flex items-center justify-between py-0.5 cursor-pointer">
                  <span className="text-xs text-zinc-300">Native SVG Layering</span>
                  <input
                    type="checkbox"
                    checked={nativeSvgLayering}
                    onChange={(e) => onChangeNativeSvgLayering(e.target.checked)}
                    className="accent-zinc-100 w-3.5 h-3.5 cursor-pointer"
                  />
                </label>
              )}
            </div>

            {/* Optional Style Modifier */}
            <div className="border-t border-white/[0.06] pt-2.5">
              <button
                type="button"
                onClick={() => setAdvancedPromptOpen((v) => !v)}
                className="w-full flex items-center justify-between text-[11px] font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <span>Optional Style Modifier</span>
                {advancedPromptOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
              {advancedPromptOpen && (
                <div className="mt-2">
                  <select
                    value={styleBias}
                    onChange={(e) => onChangeStyleBias(e.target.value)}
                    className="w-full rounded-md bg-[#09090B] border border-white/[0.09] px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none"
                  >
                    {OPTIONAL_STYLES.map((s) => (
                      <option key={s.id} value={s.id} className="bg-[#18181B]">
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
                className="border border-dashed border-white/[0.15] hover:border-white/30 bg-[#09090B] rounded-lg p-6 text-center space-y-2 cursor-pointer transition-colors"
              >
                <Upload className="w-5 h-5 text-zinc-400 mx-auto" />
                <p className="text-xs font-medium text-zinc-200">
                  Drop SVG, PNG, JPG, or WebP here
                </p>
                <p className="text-[11px] text-zinc-500">
                  Opens existing .svg directly into layers, or traces rasters cleanly into Inkscape SVG
                </p>
              </div>
            ) : (
              <div className="bg-[#09090B] border border-white/[0.09] rounded-lg p-2.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-zinc-300 truncate">{uploadPreview.name}</span>
                  <button
                    type="button"
                    onClick={() => setUploadPreview(null)}
                    className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="h-40 rounded bg-[#111214] overflow-hidden flex items-center justify-center">
                  <img
                    src={uploadPreview.dataUrl}
                    alt="Upload preview"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => onUploadAndTrace(uploadPreview.dataUrl, uploadPreview.mime)}
                  className="w-full py-2 rounded-md bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isGenerating ? "Vectorizing..." : "Trace to Inkscape SVG"}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Vectorization & Live Re-Trace Section */}
        <div className="border-t border-white/[0.06] pt-3 space-y-3">
          <button
            type="button"
            onClick={() => setTraceSectionOpen((v) => !v)}
            className="w-full flex items-center justify-between text-[11px] font-medium text-zinc-300 hover:text-white cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400" />
              Vector Trace &amp; SVGO Tuning
            </span>
            {traceSectionOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
            )}
          </button>

          {traceSectionOpen && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1">
                {(["stacked", "cutout"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateTrace("mode", m)}
                    className={`py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                      traceSettings.mode === m
                        ? "bg-[#18181B] border-white/25 text-zinc-100"
                        : "border-white/[0.06] text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    {m === "stacked" ? "Stacked (Seamless)" : "Cutout (By Color)"}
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

              <label className="flex items-center justify-between py-0.5 cursor-pointer">
                <span className="text-[11px] text-zinc-400">Auto-Isolate Backdrop</span>
                <input
                  type="checkbox"
                  checked={traceSettings.removeBackground}
                  onChange={(e) => updateTrace("removeBackground", e.target.checked)}
                  className="accent-zinc-100 w-3.5 h-3.5 cursor-pointer"
                />
              </label>

              {hasSourceImage && (
                <button
                  type="button"
                  disabled={isReTracing || isGenerating}
                  onClick={onReTrace}
                  className="w-full py-1.5 px-3 rounded-md bg-[#18181B] hover:bg-zinc-800 border border-white/[0.12] text-xs font-medium text-zinc-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isReTracing ? "animate-spin" : ""}`} />
                  <span>{isReTracing ? "Re-Tracing..." : "Re-Trace Without AI Call"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Primary Generate Footer */}
      {inputTab === "prompt" && (
        <div className="p-3 border-t border-white/[0.08] bg-[#111214]">
          <button
            type="button"
            disabled={!prompt.trim() || isGenerating || (selectedProvider && !selectedProvider.available)}
            onClick={onGenerate}
            className="w-full py-2.5 px-4 rounded-md bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-zinc-200 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isGenerating ? "Generating SVG..." : "Generate Inkscape SVG"}</span>
          </button>
        </div>
      )}
    </aside>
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
        <span className="text-zinc-400">{label}</span>
        <span className="font-mono tabular-nums text-zinc-200">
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
        className="w-full graphite-slider"
      />
    </div>
  );
}
