"use client";

import React, { useState } from "react";
import { X } from "lucide-react";

interface NewProjectDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (opts: { title: string; width: number; height: number; bg?: string; openAtlas?: boolean }) => void;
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md bg-[#111214] border border-white/[0.12] rounded-xl shadow-2xl overflow-hidden">
        <div className="h-11 px-4 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-100">New Document</h3>
          <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setWidth(p.w);
                  setHeight(p.h);
                  setOpenAtlas(Boolean(p.openAtlas));
                }}
                className="text-left p-2 rounded-md bg-[#09090B] border border-white/[0.08] hover:border-white/25 text-[11px] text-zinc-200 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1 text-xs text-zinc-400">
            <span>Document Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded bg-[#09090B] border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-100"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-zinc-400">
              <span>Width (px)</span>
              <input
                type="number"
                min={64}
                max={2048}
                value={width}
                onChange={(e) => setWidth(Number(e.target.value) || 512)}
                className="w-full rounded bg-[#09090B] border border-white/[0.1] px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </label>
            <label className="space-y-1 text-xs text-zinc-400">
              <span>Height (px)</span>
              <input
                type="number"
                min={64}
                max={2048}
                value={height}
                onChange={(e) => setHeight(Number(e.target.value) || 512)}
                className="w-full rounded bg-[#09090B] border border-white/[0.1] px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </label>
          </div>

          <div className="flex items-center justify-between text-xs text-zinc-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={useBg}
                onChange={(e) => setUseBg(e.target.checked)}
                className="accent-zinc-100"
              />
              <span>Solid Backdrop Layer</span>
            </label>
            {useBg && (
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="w-7 h-6 rounded border border-white/15 bg-transparent cursor-pointer"
              />
            )}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-white/[0.08] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded bg-[#18181B] text-xs text-zinc-300 hover:text-white cursor-pointer"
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
            className="px-4 py-1.5 rounded bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-zinc-200 cursor-pointer"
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm bg-[#111214] border border-white/[0.12] rounded-xl shadow-2xl overflow-hidden">
        <div className="h-11 px-4 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-100">Canvas Size</h3>
          <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-zinc-400">
              <span>Width (px)</span>
              <input
                type="number"
                min={64}
                max={2048}
                value={w}
                onChange={(e) => setW(Number(e.target.value) || 512)}
                className="w-full rounded bg-[#09090B] border border-white/[0.1] px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </label>
            <label className="space-y-1 text-xs text-zinc-400">
              <span>Height (px)</span>
              <input
                type="number"
                min={64}
                max={2048}
                value={h}
                onChange={(e) => setH(Number(e.target.value) || 512)}
                className="w-full rounded bg-[#09090B] border border-white/[0.1] px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={anchorCenter}
              onChange={(e) => setAnchorCenter(e.target.checked)}
              className="accent-zinc-100"
            />
            <span>Anchor artwork to center</span>
          </label>
        </div>

        <div className="px-4 py-3 border-t border-white/[0.08] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded bg-[#18181B] text-xs text-zinc-300 cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(w, h, anchorCenter);
              onClose();
            }}
            className="px-4 py-1.5 rounded bg-zinc-100 text-zinc-950 text-xs font-semibold cursor-pointer"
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

export function ColorAdjustDialog({ isOpen, onClose, onApply }: ColorAdjustDialogProps) {
  const [hueShift, setHueShift] = useState(0);
  const [saturationDelta, setSaturationDelta] = useState(0);
  const [lightnessDelta, setLightnessDelta] = useState(0);
  const [invert, setInvert] = useState(false);
  const [grayscale, setGrayscale] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm bg-[#111214] border border-white/[0.12] rounded-xl shadow-2xl overflow-hidden">
        <div className="h-11 px-4 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-100">Hue / Saturation / Recolor</h3>
          <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <label className="block space-y-1">
            <div className="flex justify-between text-zinc-400">
              <span>Hue Shift</span>
              <span className="font-mono text-zinc-200">{hueShift}°</span>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={hueShift}
              onChange={(e) => setHueShift(Number(e.target.value))}
              className="w-full graphite-slider"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-zinc-400">
              <span>Saturation</span>
              <span className="font-mono text-zinc-200">{saturationDelta > 0 ? `+${saturationDelta}` : saturationDelta}%</span>
            </div>
            <input
              type="range"
              min={-80}
              max={80}
              value={saturationDelta}
              onChange={(e) => setSaturationDelta(Number(e.target.value))}
              className="w-full graphite-slider"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-zinc-400">
              <span>Lightness</span>
              <span className="font-mono text-zinc-200">{lightnessDelta > 0 ? `+${lightnessDelta}` : lightnessDelta}%</span>
            </div>
            <input
              type="range"
              min={-60}
              max={60}
              value={lightnessDelta}
              onChange={(e) => setLightnessDelta(Number(e.target.value))}
              className="w-full graphite-slider"
            />
          </label>

          <div className="flex items-center gap-4 pt-1 text-zinc-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={grayscale} onChange={(e) => setGrayscale(e.target.checked)} className="accent-zinc-100" />
              <span>Grayscale</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} className="accent-zinc-100" />
              <span>Invert Colors</span>
            </label>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-white/[0.08] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded bg-[#18181B] text-xs text-zinc-300 cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply({ hueShift, saturationDelta, lightnessDelta, invert, grayscale });
              onClose();
            }}
            className="px-4 py-1.5 rounded bg-zinc-100 text-zinc-950 text-xs font-semibold cursor-pointer"
          >
            Apply Recolor
          </button>
        </div>
      </div>
    </div>
  );
}
