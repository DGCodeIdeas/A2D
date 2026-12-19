"use client";

import React, { useState } from "react";
import { X } from "lucide-react";

interface NewProjectDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (opts: {
    title: string;
    width: number;
    height: number;
    bg?: string;
    openAtlas?: boolean;
  }) => void;
}

const PRESETS = [
  { label: "Square Icon / Sprite (512×512)", w: 512, h: 512 },
  { label: "HD Vector Artboard (1024×1024)", w: 1024, h: 1024 },
  { label: "Widescreen Scene (1280×720)", w: 1280, h: 720 },
  { label: "Sprite Atlas Project", w: 512, h: 512, openAtlas: true },
];

export function NewProjectDialog({ isOpen, onClose, onCreate }: NewProjectDialogProps) {
  const [title, setTitle] = useState("Untitled Project");
  const [width, setWidth] = useState(512);
  const [height, setHeight] = useState(512);
  const [useBg, setUseBg] = useState(false);
  const [bgColor, setBgColor] = useState("#18181B");
  const [openAtlas, setOpenAtlas] = useState(false);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-t-[28px] sm:rounded-[28px] shadow-2xl overflow-hidden"
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--md-outline)]/40 mx-auto mt-2.5" />
        <div className="min-h-[52px] px-5 border-b border-[var(--md-outline-variant)] flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-[var(--md-on-surface)]">
            New Document
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] rounded-full inline-flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setWidth(p.w);
                  setHeight(p.h);
                  setOpenAtlas(Boolean(p.openAtlas));
                }}
                className="text-left p-2.5 rounded-2xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] hover:border-[var(--md-primary)] text-xs font-medium text-[var(--md-on-surface)] cursor-pointer transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1 text-xs text-[var(--md-on-surface-variant)]">
            <span>Document Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[40px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-3 py-2 text-xs text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-[var(--md-on-surface-variant)]">
              <span>Width (px)</span>
              <input
                type="number"
                min={64}
                max={2048}
                value={width}
                onChange={(e) => setWidth(Number(e.target.value) || 512)}
                className="w-full min-h-[40px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-3 py-2 font-mono text-xs text-[var(--md-on-surface)]"
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--md-on-surface-variant)]">
              <span>Height (px)</span>
              <input
                type="number"
                min={64}
                max={2048}
                value={height}
                onChange={(e) => setHeight(Number(e.target.value) || 512)}
                className="w-full min-h-[40px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-3 py-2 font-mono text-xs text-[var(--md-on-surface)]"
              />
            </label>
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--md-on-surface)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={useBg}
                onChange={(e) => setUseBg(e.target.checked)}
                className="accent-[var(--md-primary)] w-4 h-4"
              />
              <span>Solid Backdrop Layer</span>
            </label>
            {useBg && (
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="w-8 h-7 rounded-lg border border-[var(--md-outline-variant)] bg-transparent cursor-pointer"
              />
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--md-outline-variant)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-full text-xs font-medium text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onCreate({
                title: title.trim() || "Untitled Project",
                width,
                height,
                bg: useBg ? bgColor : undefined,
                openAtlas,
              });
              onClose();
            }}
            className="min-h-[40px] px-5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold hover:opacity-95 cursor-pointer"
          >
            Create Document
          </button>
        </div>
      </div>
    </div>
  );
}

interface CanvasSizeDialogProps {
  isOpen: boolean;
  initialWidth: number;
  initialHeight: number;
  onClose: () => void;
  onApply: (w: number, h: number, anchorCenter: boolean) => void;
}

export function CanvasSizeDialog({
  isOpen,
  initialWidth,
  initialHeight,
  onClose,
  onApply,
}: CanvasSizeDialogProps) {
  const [w, setW] = useState(initialWidth);
  const [h, setH] = useState(initialHeight);
  const [anchorCenter, setAnchorCenter] = useState(true);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-[28px] shadow-2xl overflow-hidden"
      >
        <div className="min-h-[52px] px-5 border-b border-[var(--md-outline-variant)] flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-[var(--md-on-surface)]">
            Canvas Size
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-[var(--md-on-surface-variant)]">
              <span>Width (px)</span>
              <input
                type="number"
                min={64}
                max={2048}
                value={w}
                onChange={(e) => setW(Number(e.target.value) || 512)}
                className="w-full min-h-[40px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-3 py-1.5 font-mono text-xs text-[var(--md-on-surface)]"
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--md-on-surface-variant)]">
              <span>Height (px)</span>
              <input
                type="number"
                min={64}
                max={2048}
                value={h}
                onChange={(e) => setH(Number(e.target.value) || 512)}
                className="w-full min-h-[40px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-3 py-1.5 font-mono text-xs text-[var(--md-on-surface)]"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--md-on-surface)] cursor-pointer">
            <input
              type="checkbox"
              checked={anchorCenter}
              onChange={(e) => setAnchorCenter(e.target.checked)}
              className="accent-[var(--md-primary)] w-4 h-4"
            />
            <span>Anchor artwork to center</span>
          </label>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--md-outline-variant)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-full text-xs text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(w, h, anchorCenter);
              onClose();
            }}
            className="min-h-[40px] px-5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold cursor-pointer"
          >
            Resize Canvas
          </button>
        </div>
      </div>
    </div>
  );
}

interface ColorAdjustDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (opts: {
    hueShift: number;
    saturationDelta: number;
    lightnessDelta: number;
    invert: boolean;
    grayscale: boolean;
  }) => void;
}

export function ColorAdjustDialog({
  isOpen,
  onClose,
  onApply,
}: ColorAdjustDialogProps) {
  const [hueShift, setHueShift] = useState(0);
  const [saturationDelta, setSaturationDelta] = useState(0);
  const [lightnessDelta, setLightnessDelta] = useState(0);
  const [invert, setInvert] = useState(false);
  const [grayscale, setGrayscale] = useState(false);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-[28px] shadow-2xl overflow-hidden"
      >
        <div className="min-h-[52px] px-5 border-b border-[var(--md-outline-variant)] flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-[var(--md-on-surface)]">
            Hue / Saturation / Recolor
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs">
          <label className="block space-y-1.5">
            <div className="flex justify-between text-[var(--md-on-surface-variant)]">
              <span>Hue Shift</span>
              <span className="font-mono tabular-nums text-[var(--md-on-surface)]">
                {hueShift}°
              </span>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={hueShift}
              onChange={(e) => setHueShift(Number(e.target.value))}
              className="w-full m3-slider"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-[var(--md-on-surface-variant)]">
              <span>Saturation</span>
              <span className="font-mono tabular-nums text-[var(--md-on-surface)]">
                {saturationDelta > 0 ? `+${saturationDelta}` : saturationDelta}%
              </span>
            </div>
            <input
              type="range"
              min={-80}
              max={80}
              value={saturationDelta}
              onChange={(e) => setSaturationDelta(Number(e.target.value))}
              className="w-full m3-slider"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-[var(--md-on-surface-variant)]">
              <span>Lightness</span>
              <span className="font-mono tabular-nums text-[var(--md-on-surface)]">
                {lightnessDelta > 0 ? `+${lightnessDelta}` : lightnessDelta}%
              </span>
            </div>
            <input
              type="range"
              min={-60}
              max={60}
              value={lightnessDelta}
              onChange={(e) => setLightnessDelta(Number(e.target.value))}
              className="w-full m3-slider"
            />
          </label>

          <div className="flex items-center gap-5 pt-1 text-[var(--md-on-surface)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={grayscale}
                onChange={(e) => setGrayscale(e.target.checked)}
                className="accent-[var(--md-primary)] w-4 h-4"
              />
              <span>Grayscale</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={invert}
                onChange={(e) => setInvert(e.target.checked)}
                className="accent-[var(--md-primary)] w-4 h-4"
              />
              <span>Invert Colors</span>
            </label>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--md-outline-variant)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-full text-xs text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply({ hueShift, saturationDelta, lightnessDelta, invert, grayscale });
              onClose();
            }}
            className="min-h-[40px] px-5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold cursor-pointer"
          >
            Apply Recolor
          </button>
        </div>
      </div>
    </div>
  );
}
