"use client";

import React, { useState } from "react";
import {
  X,
  Sparkles,
  Grid2x2,
  Cloud,
  Monitor,
  Smartphone,
  ShieldCheck,
  Keyboard,
  Info,
  ArrowRight,
  Check,
} from "lucide-react";

interface WelcomeOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTryAtlasMode: () => void;
  onNewDocument: () => void;
}

export function WelcomeOnboardingModal({
  isOpen,
  onClose,
  onTryAtlasMode,
  onNewDocument,
}: WelcomeOnboardingModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] shadow-2xl flex flex-col"
      >
        {/* Hero Visual Banner */}
        <div className="relative h-44 sm:h-52 w-full overflow-hidden shrink-0 bg-[var(--md-surface-lowest)]">
          <img
            src="/og-banner.jpg"
            alt="Aether2D Studio — AI Vector and 2D Sprite Sheet Suite"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--md-surface-container)] via-black/35 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close welcome dialog"
            className="absolute top-3 right-3 min-w-[44px] min-h-[44px] rounded-full bg-black/50 text-white hover:bg-black/70 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="absolute bottom-3 left-5 right-5 flex items-center gap-3">
            <img
              src="/app-icon.jpg"
              alt="Aether2D Studio emblem"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-2xl border border-white/20 shadow-md shrink-0 object-cover"
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-indigo-300">
                Welcome to Aether2D Studio
              </p>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                AI Vector &amp; HD-2D Sprite Sheet Suite
              </h2>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FeatureTile
              Icon={Sparkles}
              title="AI Inkscape Vectorization"
              desc="Generate multi-layer SVGs directly from prompts or trace raster uploads with tunable VTracer & SVGO controls."
            />
            <FeatureTile
              Icon={Grid2x2}
              title="8×8 Sprite Atlas Studio"
              desc="Parse complex multi-row sprite sheets, lock character anchors, align foot baselines, and preview live FPS loops."
            />
            <FeatureTile
              Icon={Cloud}
              title="Cloud Library & Checkpoints"
              desc="Save drafts locally or sign in with Google to sync asset packs, folders, and non-destructive version history."
            />
            <FeatureTile
              Icon={Monitor}
              title="Adaptive Desktop + Mobile"
              desc="Create, preview, animate, and export from anywhere. Full pen drawing, layers, and WASD sandbox run on desktop."
            />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2 border-t border-[var(--md-outline-variant)]">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTryAtlasMode();
                }}
                className="min-h-[44px] px-4 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 cursor-pointer"
              >
                <Grid2x2 className="w-4 h-4" />
                <span>Open Sprite Atlas</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNewDocument();
                }}
                className="min-h-[44px] px-4 rounded-full border border-[var(--md-outline-variant)] text-[var(--md-on-surface)] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--md-surface-high)] cursor-pointer"
              >
                <span>Blank Artboard</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-6 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer"
            >
              <span>Enter Studio</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeatureTile({
  Icon,
  title,
  desc,
}: {
  Icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
}) {
  return (
    <div className="rounded-2xl bg-[var(--md-surface-low)] border border-[var(--md-outline-variant)] p-3.5 flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center shrink-0">
        <Icon className="w-4 h-4" />
      </div>
      <div className="space-y-0.5 min-w-0">
        <h3 className="text-xs font-semibold text-[var(--md-on-surface)]">{title}</h3>
        <p className="text-[11px] leading-relaxed text-[var(--md-on-surface-variant)]">
          {desc}
        </p>
      </div>
    </div>
  );
}

interface AboutLegalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReopenWelcome: () => void;
}

type AboutTab = "capabilities" | "shortcuts" | "legal" | "about";

export function AboutLegalModal({
  isOpen,
  onClose,
  onReopenWelcome,
}: AboutLegalModalProps) {
  const [tab, setTab] = useState<AboutTab>("capabilities");

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[90vh] rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--md-outline)]/40 mx-auto mt-2.5" />

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--md-outline-variant)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/app-icon.jpg"
              alt="Aether2D Studio"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover border border-[var(--md-outline-variant)]"
            />
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--md-on-surface)]">
                Aether2D Studio
              </h2>
              <p className="text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
                Release 2.0 &middot; Material Design 3 Edition
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-highest)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* M3 Segmented Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-[var(--md-outline-variant)] overflow-x-auto">
          <div className="inline-flex rounded-full bg-[var(--md-surface-low)] border border-[var(--md-outline-variant)] p-1 gap-1">
            {(
              [
                { id: "capabilities", label: "Capabilities", Icon: Monitor },
                { id: "shortcuts", label: "Shortcuts", Icon: Keyboard },
                { id: "legal", label: "Privacy & Terms", Icon: ShieldCheck },
                { id: "about", label: "Credits", Icon: Info },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  tab === id
                    ? "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]"
                    : "text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs leading-relaxed text-[var(--md-on-surface-variant)]">
          {tab === "capabilities" && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[var(--md-surface-low)] border border-[var(--md-outline-variant)] p-4 space-y-2.5">
                <div className="flex items-center gap-2 font-semibold text-[var(--md-on-surface)]">
                  <Smartphone className="w-4 h-4 text-[var(--md-primary)]" />
                  <span>Supported on Mobile, Tablet &amp; Desktop</span>
                </div>
                <ul className="space-y-1.5">
                  {[
                    "AI Text-to-SVG & Image-to-SVG prompt studio with negative prompt",
                    "8×8 Sprite Atlas prompt parsing, live FPS animation & cell inspection",
                    "Touch-friendly artwork preview with pan, zoom & grid backdrop toggle",
                    "Cloud/Local Project Hub, search, folders, version checkpoints & exports",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[var(--md-tertiary)] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-[var(--md-surface-low)] border border-[var(--md-outline-variant)] p-4 space-y-2.5">
                <div className="flex items-center gap-2 font-semibold text-[var(--md-on-surface)]">
                  <Monitor className="w-4 h-4 text-[var(--md-primary)]" />
                  <span>Desktop-Only Precision Tools (1024px+ Recommended)</span>
                </div>
                <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                  Mobile editing is not supported yet for these pointer- and keyboard-intensive workflows:
                </p>
                <ul className="space-y-1.5 list-disc pl-5">
                  <li>Freehand Pen, Shape drawing tools &amp; node scale/rotate handles</li>
                  <li>Application Menu Bar (File, Edit, Image, Layer, Select, View, Atlas)</li>
                  <li>Layer Z-order, merge/flatten, global color swap &amp; raw SVG XML inspector</li>
                  <li>Split-wipe raster comparator, pixel rulers &amp; WASD 2D Sandbox</li>
                </ul>
              </div>
            </div>
          )}

          {tab === "shortcuts" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                ["Ctrl / Cmd + S", "Save active project"],
                ["Ctrl / Cmd + Shift + S", "Save as duplicate copy"],
                ["Ctrl / Cmd + Z / Y", "Undo / Redo vector edits"],
                ["Ctrl / Cmd + N / O", "New document / Open Project Hub"],
                ["Ctrl / Cmd + C / X / V", "Cut, Copy, Paste SVG shapes"],
                ["Ctrl / Cmd + D / A", "Duplicate selection / Select all"],
                ["V / P / R / O / L", "Select, Pen, Rect, Ellipse, Line"],
                ["T / G / I / E / H", "Text, Bucket, Eyedropper, Eraser, Pan"],
              ].map(([keys, desc]) => (
                <div
                  key={keys}
                  className="rounded-xl bg-[var(--md-surface-low)] border border-[var(--md-outline-variant)] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-[var(--md-on-surface)]">{desc}</span>
                  <span className="font-mono text-[10px] text-[var(--md-primary)] shrink-0">
                    {keys}
                  </span>
                </div>
              ))}
            </div>
          )}

          {tab === "legal" && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-[var(--md-on-surface)]">
                  Privacy Summary
                </h3>
                <p>
                  Aether2D Studio stores active drafts, folders, and version checkpoints in your browser&apos;s local storage so work is never lost between sessions. When you choose to sign in with Google, your saved projects and checkpoints sync securely to your private Firebase Firestore workspace. Prompts sent to AI engines are proxied server-side without exposing API keys in the browser.
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-[var(--md-on-surface)]">
                  Terms of Use &amp; Asset Ownership
                </h3>
                <p>
                  You retain rights to export and integrate SVGs, PNG sprite sheets, and Godot/Phaser metadata generated or edited inside your workspace, subject to the upstream terms of the selected model provider. Please ensure uploaded reference artwork is licensed for your intended use.
                </p>
              </div>
            </div>
          )}

          {tab === "about" && (
            <div className="space-y-3">
              <p>
                <strong className="text-[var(--md-on-surface)]">Aether2D Studio</strong> combines AI-assisted synthesis, deterministic VTracer &amp; SVGO optimization, Inkscape-compatible SVG layers, and multi-row 2D game sprite sheet tooling into one cohesive Material Design 3 web suite.
              </p>
              <div className="rounded-2xl bg-[var(--md-surface-low)] border border-[var(--md-outline-variant)] p-3.5 space-y-1 font-mono text-[11px]">
                <div>Engine Stack: Next.js App Router &middot; React 19 &middot; Tailwind CSS v4</div>
                <div>Vector Pipeline: @visioncortex/vtracer &middot; SVGO &middot; Inkscape XML</div>
                <div>Sync &amp; Auth: Firebase Authentication &amp; Cloud Firestore</div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--md-outline-variant)] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onReopenWelcome();
            }}
            className="min-h-[40px] px-4 rounded-full text-xs font-medium text-[var(--md-primary)] hover:bg-[var(--md-primary-container)]/40 cursor-pointer"
          >
            View Welcome Tour
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
