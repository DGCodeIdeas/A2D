"use client";

import React from "react";
import { Monitor, Smartphone, Sparkles, Grid2x2, Download, X, Lock } from "lucide-react";

interface DesktopOnlyGateProps {
  featureName: string;
  description?: string;
  onSwitchToCanvas?: () => void;
  onSwitchToAtlas?: () => void;
  onOpenExport?: () => void;
}

export function DesktopOnlyGate({
  featureName,
  description,
  onSwitchToCanvas,
  onSwitchToAtlas,
  onOpenExport,
}: DesktopOnlyGateProps) {
  return (
    <div className="flex-1 h-full flex items-center justify-center p-4 sm:p-6 bg-[var(--md-surface)] overflow-y-auto">
      <div className="w-full max-w-md rounded-[28px] bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] p-6 space-y-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center shrink-0">
            <Monitor className="w-6 h-6" />
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-on-surface-variant)] pt-1">
            <Lock className="w-3.5 h-3.5" />
            <span>Desktop Only</span>
          </span>
        </div>

        <div className="space-y-2">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--md-on-surface)]">
            {featureName}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--md-on-surface-variant)]">
            {description ||
              "This precision desktop workspace tool requires a pointer, hover states, and keyboard shortcuts. Mobile devices are not supported for this function yet."}
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--md-surface-low)] border border-[var(--md-outline-variant)] p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--md-on-surface)]">
            <Smartphone className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
            <span>Available on Mobile &amp; Tablet right now:</span>
          </div>
          <ul className="text-xs text-[var(--md-on-surface-variant)] space-y-1 pl-6 list-disc">
            <li>AI Text-to-SVG &amp; Image-to-SVG generation</li>
            <li>Sprite Atlas parsing, FPS playback &amp; frame slicing</li>
            <li>Pan/zoom preview, cloud projects &amp; full exports</li>
          </ul>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          {onSwitchToCanvas && (
            <button
              type="button"
              onClick={onSwitchToCanvas}
              className="flex-1 min-h-[44px] px-4 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all m3-ease cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Preview Canvas</span>
            </button>
          )}
          {onSwitchToAtlas && (
            <button
              type="button"
              onClick={onSwitchToAtlas}
              className="flex-1 min-h-[44px] px-4 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.98] transition-all m3-ease cursor-pointer"
            >
              <Grid2x2 className="w-4 h-4" />
              <span>Atlas Player</span>
            </button>
          )}
          {onOpenExport && (
            <button
              type="button"
              onClick={onOpenExport}
              className="min-h-[44px] px-4 rounded-full border border-[var(--md-outline-variant)] bg-[var(--md-surface-lowest)] text-[var(--md-on-surface)] text-xs font-medium flex items-center justify-center gap-2 hover:bg-[var(--md-surface-high)] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface DesktopOnlyModalProps {
  isOpen: boolean;
  featureName: string;
  onClose: () => void;
  onSwitchToAtlas?: () => void;
}

export function DesktopOnlyModal({
  isOpen,
  featureName,
  onClose,
  onSwitchToAtlas,
}: DesktopOnlyModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] p-6 space-y-5 shadow-xl"
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--md-outline)]/40 mx-auto -mt-2 mb-1" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center shrink-0">
              <Monitor className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-medium text-[var(--md-primary)] block">
                Desktop-Only Function
              </span>
              <h3 className="font-display text-base font-semibold text-[var(--md-on-surface)]">
                {featureName}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close notice"
            className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-highest)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-[var(--md-on-surface-variant)]">
          Mobile devices are not supported for precision vector editing, multi-menu canvas transforms, or keyboard playtesting yet. Open{" "}
          <strong className="text-[var(--md-on-surface)] font-medium">Aether2D Studio</strong> on a desktop browser (1024px+) to unlock this tool.
        </p>

        <div className="flex flex-col sm:flex-row gap-2.5">
          {onSwitchToAtlas && (
            <button
              type="button"
              onClick={() => {
                onSwitchToAtlas();
                onClose();
              }}
              className="flex-1 min-h-[44px] px-4 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Grid2x2 className="w-4 h-4" />
              <span>Open Sprite Atlas</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] px-4 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
