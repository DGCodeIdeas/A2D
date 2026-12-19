"use client";

import React, { useEffect, useRef, useState } from "react";
import { X, Download, Copy, Check } from "lucide-react";
import { DesktopOnlyGate } from "@/components/desktop-only-gate";
import { toPlainWebSvg } from "@/lib/svg-sanitizer";
import { downloadFile, slugifyFilename } from "@/lib/export-utils";
import { generateStandAloneHtmlGame } from "@/lib/web-framework-generators";
import type { StudioProject } from "@/lib/vector-types";

interface WebGameModalProps {
  isOpen: boolean;
  project: StudioProject;
  onClose: () => void;
}

export function WebGameModal({ isOpen, project, onClose }: WebGameModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [spriteScale, setSpriteScale] = useState(112);
  const [pixelCrisp, setPixelCrisp] = useState(project.focusMode === "game-asset");
  const [copiedHtml, setCopiedHtml] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.src =
      "data:image/svg+xml;utf8," + encodeURIComponent(toPlainWebSvg(project.svg));

    const actor = {
      x: canvas.width / 2,
      y: canvas.height / 2 + 12,
      flip: false,
    };
    const keys: Record<string, boolean> = {};

    const onKeyDown = (e: KeyboardEvent) => {
      keys[e.key.toLowerCase()] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.key.toLowerCase()] = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    let rafId = 0;
    const render = (now: number) => {
      ctx.imageSmoothingEnabled = !pixelCrisp;
      let dx = 0;
      let dy = 0;
      if (keys["a"] || keys["arrowleft"]) {
        dx -= 1;
        actor.flip = true;
      }
      if (keys["d"] || keys["arrowright"]) {
        dx += 1;
        actor.flip = false;
      }
      if (keys["w"] || keys["arrowup"]) dy -= 1;
      if (keys["s"] || keys["arrowdown"]) dy += 1;

      if (dx && dy) {
        dx *= 0.7071;
        dy *= 0.7071;
      }

      actor.x = Math.max(48, Math.min(canvas.width - 48, actor.x + dx * 3.2));
      actor.y = Math.max(48, Math.min(canvas.height - 48, actor.y + dy * 3.2));

      const moving = dx !== 0 || dy !== 0;
      const bob = moving ? Math.sin(now * 0.018) * 4 : Math.sin(now * 0.004) * 1.5;

      ctx.fillStyle = "#0F111A";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = "rgba(165,180,252,0.08)";
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.beginPath();
      ctx.ellipse(
        actor.x,
        actor.y + spriteScale * 0.44,
        spriteScale * 0.28,
        8,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      if (img.complete) {
        ctx.save();
        ctx.translate(actor.x, actor.y + bob);
        if (actor.flip) ctx.scale(-1, 1);
        ctx.drawImage(img, -spriteScale / 2, -spriteScale / 2, spriteScale, spriteScale);
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [isOpen, project.svg, spriteScale, pixelCrisp]);

  if (!isOpen) return null;

  const htmlBundle = generateStandAloneHtmlGame(project);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-[28px] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="min-h-[56px] px-5 border-b border-[var(--md-outline-variant)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h3 className="font-display text-sm font-semibold text-[var(--md-on-surface)]">
              2D Sprite Sandbox
            </h3>
            <span className="hidden lg:inline text-xs text-[var(--md-on-surface-variant)]">
              WASD / Arrow keys to test movement &amp; flip
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sandbox"
            className="min-w-[40px] min-h-[40px] rounded-full inline-flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile/Tablet Explicit Gate (< lg) */}
        <div className="lg:hidden">
          <DesktopOnlyGate
            featureName="2D Keyboard Sandbox (WASD)"
            description="Interactive keyboard playtesting requires a physical keyboard on a desktop viewport (1024px+). Mobile devices are not supported for sandbox testing yet."
            onSwitchToCanvas={onClose}
          />
        </div>

        {/* Desktop Interactive Sandbox (>= lg) */}
        <div className="hidden lg:block">
          <div className="p-5 bg-[var(--md-surface-lowest)] flex items-center justify-center">
            <canvas
              ref={canvasRef}
              width={640}
              height={360}
              className="w-full max-w-[640px] aspect-video rounded-2xl border border-[var(--md-outline-variant)]"
            />
          </div>

          <div className="px-5 py-3.5 border-t border-[var(--md-outline-variant)] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2.5">
                <span className="text-xs text-[var(--md-on-surface-variant)]">Size</span>
                <input
                  type="range"
                  min={48}
                  max={220}
                  value={spriteScale}
                  onChange={(e) => setSpriteScale(Number(e.target.value))}
                  className="w-28 m3-slider"
                />
                <span className="font-mono text-xs tabular-nums text-[var(--md-on-surface)] w-11">
                  {spriteScale}px
                </span>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--md-on-surface)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pixelCrisp}
                  onChange={(e) => setPixelCrisp(e.target.checked)}
                  className="accent-[var(--md-primary)] w-4 h-4 cursor-pointer"
                />
                <span>Nearest-Neighbor</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(htmlBundle).catch(() => {});
                  setCopiedHtml(true);
                  setTimeout(() => setCopiedHtml(false), 1800);
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-medium cursor-pointer"
              >
                {copiedHtml ? (
                  <Check className="w-3.5 h-3.5 text-[var(--md-tertiary)]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedHtml ? "Copied HTML" : "Copy HTML"}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    htmlBundle,
                    `${slugifyFilename(project.title)}-sandbox.html`,
                    "text/html;charset=utf-8"
                  )
                }
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Playable HTML</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
