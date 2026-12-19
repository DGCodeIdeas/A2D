"use client";

import React, { useState } from "react";
import {
  Layers,
  History,
  Code2,
  Download,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  ArrowUp,
  ArrowDown,
  Merge,
  Trash2,
  Pencil,
  Check,
  Copy,
  Plus,
  CopyPlus,
  BookmarkPlus,
  RotateCcw,
  GitBranch,
  Star,
  Gamepad2,
} from "lucide-react";
import { DesktopOnlyGate } from "@/components/desktop-only-gate";
import {
  addEmptyLayer,
  deleteLayer,
  duplicateLayer,
  flattenVisibleLayers,
  mergeLayerDown,
  moveLayerOrder,
  recolorLayerFills,
  renameLayerLabel,
  replaceGlobalColor,
  setLayerBlendMode,
  setLayerOpacity,
  setLayerStroke,
  toggleLayerLock,
  toggleLayerVisibility,
} from "@/lib/svg-dom-editor";
import { toPlainWebSvg } from "@/lib/svg-sanitizer";
import {
  downloadInkscapeSvg,
  downloadPlainSvg,
  downloadPngFromSvg,
  generateGodotSnippet,
  generateUnitySnippet,
  generateReactSvgSnippet,
} from "@/lib/export-utils";
import {
  generatePhaserCode,
  generatePixiCode,
  generateThreeJsCode,
  generateKaplayCode,
  generateCanvas2DCode,
} from "@/lib/web-framework-generators";
import type {
  LayerBlendMode,
  ProjectFolder,
  ProjectStatus,
  ProjectVersion,
  StudioProject,
} from "@/lib/vector-types";

interface InspectorPanelProps {
  project: StudioProject;
  activeLayerId: string | null;
  onSelectLayer: (layerId: string) => void;
  onUpdateSvg: (nextSvg: string, recordUndo?: boolean) => void;
  onUpdateProjectMeta: (patch: Partial<StudioProject>) => void;
  folders: ProjectFolder[];
  versions: ProjectVersion[];
  loadingVersions: boolean;
  onCreateCheckpoint: (label: string, note?: string) => Promise<void>;
  onRestoreVersion: (v: ProjectVersion) => void;
  onBranchVersion: (v: ProjectVersion) => void;
  onDeleteVersion: (v: ProjectVersion) => void;
  onExportBundle: () => void;
  onOpenSandbox: () => void;
  onNotify: (msg: string) => void;
  isCompactViewport?: boolean;
  onSwitchToCanvasMobile?: () => void;
  onSwitchToAtlasMobile?: () => void;
}

const BLEND_MODES: LayerBlendMode[] = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
];

const STATUS_OPTIONS: Array<{ id: ProjectStatus; label: string }> = [
  { id: "draft", label: "Draft" },
  { id: "in-progress", label: "In Progress" },
  { id: "review", label: "Review" },
  { id: "approved", label: "Approved" },
];

export function InspectorPanel({
  project,
  activeLayerId,
  onSelectLayer,
  onUpdateSvg,
  onUpdateProjectMeta,
  folders,
  versions,
  loadingVersions,
  onCreateCheckpoint,
  onRestoreVersion,
  onBranchVersion,
  onDeleteVersion,
  onExportBundle,
  onOpenSandbox,
  onNotify,
  isCompactViewport = false,
  onSwitchToCanvasMobile,
  onSwitchToAtlasMobile,
}: InspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<"layers" | "versions" | "code" | "export">(
    isCompactViewport ? "export" : "layers"
  );
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState("");
  const [codeFlavor, setCodeFlavor] = useState<"inkscape" | "plain">("inkscape");
  const [engineSnippet, setEngineSnippet] = useState<string>("react");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [checkpointLabel, setCheckpointLabel] = useState("");
  const [tagDraft, setTagDraft] = useState("");

  const activeLayer =
    project.layers.find((l) => l.id === activeLayerId) ||
    project.layers[project.layers.length - 1] ||
    null;

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify("Copied to clipboard");
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify("Clipboard permission unavailable");
    }
  };

  const commitRename = (layerId: string) => {
    if (labelDraft.trim()) {
      onUpdateSvg(renameLayerLabel(project.svg, layerId, labelDraft), true);
    }
    setEditingLayerId(null);
  };

  const handleAddTag = () => {
    const clean = tagDraft.trim().toLowerCase().slice(0, 32);
    if (!clean) return;
    const current = project.tags || [];
    if (!current.includes(clean) && current.length < 12) {
      onUpdateProjectMeta({ tags: [...current, clean] });
    }
    setTagDraft("");
  };

  const getSnippetText = (): string => {
    switch (engineSnippet) {
      case "godot":
        return generateGodotSnippet(project);
      case "unity":
        return generateUnitySnippet(project);
      case "phaser":
        return generatePhaserCode(project);
      case "pixi":
        return generatePixiCode(project);
      case "three":
        return generateThreeJsCode(project);
      case "kaplay":
        return generateKaplayCode(project);
      case "canvas":
        return generateCanvas2DCode(project);
      default:
        return generateReactSvgSnippet(project);
    }
  };

  const codePreview =
    codeFlavor === "inkscape" ? project.svg : toPlainWebSvg(project.svg);

  return (
    <aside className="w-full lg:w-[304px] xl:w-[328px] shrink-0 h-full bg-[var(--md-surface-low)] border-l border-[var(--md-outline-variant)] flex flex-col overflow-hidden">
      {/* M3 Segmented Inspector Tabs */}
      <div className="p-3 border-b border-[var(--md-outline-variant)]">
        <div className="grid grid-cols-4 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-full p-1 gap-0.5">
          {[
            { id: "layers" as const, label: "Layers", Icon: Layers },
            { id: "versions" as const, label: "History", Icon: History },
            { id: "code" as const, label: "Code", Icon: Code2 },
            { id: "export" as const, label: "Export", Icon: Download },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[38px] lg:min-h-[32px] text-[11px] font-medium rounded-full flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                activeTab === id
                  ? "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]"
                  : "text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {activeTab === "layers" &&
          (isCompactViewport ? (
            <DesktopOnlyGate
              featureName="Vector Layer Stack & Recolor"
              description="Deep Inkscape layer reordering, blend modes, merge/flatten, and path property editing require a desktop viewport (1024px+). Mobile editing is not supported yet."
              onSwitchToCanvas={onSwitchToCanvasMobile}
              onSwitchToAtlas={onSwitchToAtlasMobile}
              onOpenExport={() => setActiveTab("export")}
            />
          ) : (
            <>
              {activeLayer && (
                <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--md-on-surface)] truncate">
                      Active: {activeLayer.label}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--md-on-surface-variant)]">
                      {Math.round((activeLayer.opacity ?? 1) * 100)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
                      <span>Blend Mode</span>
                      <select
                        value={activeLayer.blendMode || "normal"}
                        onChange={(e) =>
                          onUpdateSvg(
                            setLayerBlendMode(
                              project.svg,
                              activeLayer.id,
                              e.target.value as LayerBlendMode
                            ),
                            true
                          )
                        }
                        className="w-full rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2 py-1.5 text-xs text-[var(--md-on-surface)] capitalize"
                      >
                        {BLEND_MODES.map((bm) => (
                          <option key={bm} value={bm}>
                            {bm}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
                      <span>Opacity</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round((activeLayer.opacity ?? 1) * 100)}
                        onChange={(e) =>
                          onUpdateSvg(
                            setLayerOpacity(
                              project.svg,
                              activeLayer.id,
                              Number(e.target.value) / 100
                            ),
                            false
                          )
                        }
                        onMouseUp={(e) =>
                          onUpdateSvg(
                            setLayerOpacity(
                              project.svg,
                              activeLayer.id,
                              Number((e.target as HTMLInputElement).value) / 100
                            ),
                            true
                          )
                        }
                        className="w-full m3-slider mt-2"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--md-outline-variant)] text-[11px] text-[var(--md-on-surface-variant)]">
                    <span className="inline-flex items-center gap-1.5">
                      Stroke
                      <input
                        type="color"
                        value={activeLayer.stroke || "#18181B"}
                        onChange={(e) =>
                          onUpdateSvg(
                            setLayerStroke(
                              project.svg,
                              activeLayer.id,
                              e.target.value,
                              Math.max(1, activeLayer.strokeWidth || 2)
                            ),
                            true
                          )
                        }
                        className="w-5 h-5 rounded-md border border-[var(--md-outline-variant)] bg-transparent cursor-pointer"
                      />
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={24}
                      value={activeLayer.strokeWidth || 0}
                      onChange={(e) =>
                        onUpdateSvg(
                          setLayerStroke(
                            project.svg,
                            activeLayer.id,
                            activeLayer.stroke || "#18181B",
                            Number(e.target.value) || 0
                          ),
                          true
                        )
                      }
                      className="w-12 bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-lg px-1.5 py-0.5 font-mono text-xs text-[var(--md-on-surface)]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSvg(duplicateLayer(project.svg, activeLayer.id), true)
                      }
                      title="Duplicate layer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-[11px] font-medium cursor-pointer"
                    >
                      <CopyPlus className="w-3 h-3" />
                      <span>Dup</span>
                    </button>
                  </div>
                </div>
              )}

              {project.palette.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                      Palette ({project.palette.length})
                    </span>
                    <span className="text-[11px] text-[var(--md-on-surface-variant)]">
                      Click to swap
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {project.palette.map((hex) => (
                      <label
                        key={hex}
                        title={`Recolor ${hex}`}
                        className="relative w-6 h-6 rounded-lg border border-[var(--md-outline-variant)] cursor-pointer overflow-hidden hover:scale-105 transition-transform"
                        style={{ backgroundColor: hex }}
                      >
                        <input
                          type="color"
                          value={hex}
                          onChange={(e) =>
                            onUpdateSvg(
                              replaceGlobalColor(project.svg, hex, e.target.value),
                              true
                            )
                          }
                          className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2 border-t border-[var(--md-outline-variant)] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                    Layers ({project.layers.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={project.layers.length <= 1}
                      onClick={() =>
                        onUpdateSvg(flattenVisibleLayers(project.svg), true)
                      }
                      className="px-2 py-1 rounded-full text-[11px] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] disabled:opacity-30 cursor-pointer"
                    >
                      Flatten
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSvg(addEmptyLayer(project.svg), true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-[11px] font-medium cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New</span>
                    </button>
                  </div>
                </div>

                {project.layers.length === 0 ? (
                  <p className="text-xs text-[var(--md-on-surface-variant)] py-4 text-center">
                    No layer groups in SVG yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {project.layers.map((layer, index) => {
                      const isEditing = editingLayerId === layer.id;
                      const isSelected = activeLayer?.id === layer.id;
                      return (
                        <div
                          key={layer.id}
                          onClick={() => onSelectLayer(layer.id)}
                          className={`group rounded-2xl border px-2.5 py-2 transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-[var(--md-primary-container)]/35 border-[var(--md-primary)]/45"
                              : layer.visible
                              ? "bg-[var(--md-surface-lowest)] border-[var(--md-outline-variant)] hover:border-[var(--md-outline)]"
                              : "bg-[var(--md-surface-lowest)]/50 border-[var(--md-outline-variant)] opacity-55"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateSvg(
                                  toggleLayerVisibility(project.svg, layer.id),
                                  true
                                );
                              }}
                              title={layer.visible ? "Hide layer" : "Show layer"}
                              className="text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] shrink-0 cursor-pointer"
                            >
                              {layer.visible ? (
                                <Eye className="w-3.5 h-3.5" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateSvg(
                                  toggleLayerLock(project.svg, layer.id),
                                  true
                                );
                              }}
                              title={layer.locked ? "Unlock layer" : "Lock layer"}
                              className={`shrink-0 cursor-pointer ${
                                layer.locked
                                  ? "text-amber-500"
                                  : "text-[var(--md-outline)] hover:text-[var(--md-on-surface)]"
                              }`}
                            >
                              {layer.locked ? (
                                <Lock className="w-3 h-3" />
                              ) : (
                                <Unlock className="w-3 h-3" />
                              )}
                            </button>

                            <label
                              title="Recolor layer fills"
                              onClick={(e) => e.stopPropagation()}
                              className="relative w-3.5 h-3.5 rounded border border-[var(--md-outline-variant)] shrink-0 cursor-pointer overflow-hidden"
                              style={{ backgroundColor: layer.color }}
                            >
                              <input
                                type="color"
                                value={layer.color}
                                onChange={(e) =>
                                  onUpdateSvg(
                                    recolorLayerFills(
                                      project.svg,
                                      layer.id,
                                      e.target.value
                                    ),
                                    true
                                  )
                                }
                                className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                              />
                            </label>

                            <div className="flex-1 min-w-0">
                              {isEditing ? (
                                <div
                                  className="flex items-center gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    type="text"
                                    value={labelDraft}
                                    autoFocus
                                    onChange={(e) => setLabelDraft(e.target.value)}
                                    onBlur={() => commitRename(layer.id)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") commitRename(layer.id);
                                      if (e.key === "Escape") setEditingLayerId(null);
                                    }}
                                    className="w-full bg-[var(--md-surface-lowest)] border border-[var(--md-primary)] rounded-lg px-2 py-0.5 text-xs text-[var(--md-on-surface)] focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => commitRename(layer.id)}
                                    className="text-[var(--md-tertiary)] cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div
                                  onDoubleClick={() => {
                                    setEditingLayerId(layer.id);
                                    setLabelDraft(layer.label);
                                  }}
                                  className="text-xs font-medium text-[var(--md-on-surface)] truncate"
                                >
                                  {layer.label}
                                </div>
                              )}
                            </div>

                            <span className="font-mono text-[10px] tabular-nums text-[var(--md-on-surface-variant)] shrink-0">
                              {layer.pathCount}
                            </span>
                          </div>

                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center justify-end gap-0.5 mt-1.5 pt-1 border-t border-[var(--md-outline-variant)] opacity-80 group-hover:opacity-100"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setEditingLayerId(layer.id);
                                setLabelDraft(layer.label);
                              }}
                              title="Rename"
                              className="p-1 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() =>
                                onUpdateSvg(
                                  moveLayerOrder(project.svg, layer.id, "down"),
                                  true
                                )
                              }
                              title="Move backward"
                              className="p-1 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] disabled:opacity-25 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={index === project.layers.length - 1}
                              onClick={() =>
                                onUpdateSvg(
                                  moveLayerOrder(project.svg, layer.id, "up"),
                                  true
                                )
                              }
                              title="Move forward"
                              className="p-1 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] disabled:opacity-25 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() =>
                                onUpdateSvg(
                                  mergeLayerDown(project.svg, layer.id),
                                  true
                                )
                              }
                              title="Merge down"
                              className="p-1 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] disabled:opacity-25 cursor-pointer"
                            >
                              <Merge className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={project.layers.length <= 1}
                              onClick={() =>
                                onUpdateSvg(deleteLayer(project.svg, layer.id), true)
                              }
                              title="Delete layer"
                              className="p-1 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] hover:bg-[var(--md-surface-high)] disabled:opacity-25 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ))}

        {activeTab === "versions" && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                  Project Details
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateProjectMeta({ starred: !project.starred })}
                  className={`min-h-[34px] px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                    project.starred
                      ? "bg-amber-500/15 text-amber-500"
                      : "text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)]"
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${project.starred ? "fill-amber-400" : ""}`} />
                  <span>{project.starred ? "Starred" : "Star"}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
                  <span>Workflow Status</span>
                  <select
                    value={project.status || "draft"}
                    onChange={(e) =>
                      onUpdateProjectMeta({ status: e.target.value as ProjectStatus })
                    }
                    className="w-full min-h-[38px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--md-on-surface)]"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
                  <span>Folder / Pack</span>
                  <select
                    value={project.folderId || ""}
                    onChange={(e) =>
                      onUpdateProjectMeta({ folderId: e.target.value || null })
                    }
                    className="w-full min-h-[38px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--md-on-surface)]"
                  >
                    <option value="">Unfiled</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] text-[var(--md-on-surface-variant)]">
                  Tags
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    placeholder="Add tag (e.g. hero, idle)..."
                    className="flex-1 min-h-[38px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--md-on-surface)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="min-h-[38px] px-3.5 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-medium cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {(project.tags?.length || 0) > 0 && (
                  <div className="flex flex-wrap gap-2 text-xs text-[var(--md-on-surface-variant)] pt-0.5">
                    {project.tags?.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 border-b border-[var(--md-outline-variant)] pb-0.5"
                      >
                        #{t}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProjectMeta({
                              tags: (project.tags || []).filter((x) => x !== t),
                            })
                          }
                          className="text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] cursor-pointer"
                        >
                          &times;
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <label className="block space-y-1 text-[11px] text-[var(--md-on-surface-variant)]">
                <span>Production Notes</span>
                <textarea
                  rows={2}
                  value={project.notes || ""}
                  onChange={(e) => onUpdateProjectMeta({ notes: e.target.value })}
                  placeholder="Animation notes, palette specs, export checklist..."
                  className="w-full rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-2 text-xs text-[var(--md-on-surface)] focus:outline-none resize-y"
                />
              </label>
            </div>

            <div className="border-t border-[var(--md-outline-variant)] pt-3 space-y-2.5">
              <span className="block text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                Version Checkpoints ({versions.length})
              </span>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={checkpointLabel}
                  onChange={(e) => setCheckpointLabel(e.target.value)}
                  placeholder={`v${versions.length + 1} · Checkpoint label...`}
                  className="flex-1 min-h-[40px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--md-on-surface)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const label =
                      checkpointLabel.trim() || `v${versions.length + 1} Checkpoint`;
                    void onCreateCheckpoint(label);
                    setCheckpointLabel("");
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>

              {loadingVersions ? (
                <p className="text-xs text-[var(--md-on-surface-variant)] py-4 text-center">
                  Loading history...
                </p>
              ) : versions.length === 0 ? (
                <p className="text-xs text-[var(--md-on-surface-variant)] py-3 text-center">
                  Save named checkpoints to roll back or branch non-destructively anytime.
                </p>
              ) : (
                <div className="space-y-2">
                  {versions.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--md-on-surface)] truncate">
                          {v.label}
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-[var(--md-on-surface-variant)] shrink-0">
                          {new Date(v.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--md-on-surface-variant)] font-mono tabular-nums">
                        <span>
                          {v.layerCount} layers &middot; {v.pathCount} paths
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onRestoreVersion(v)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-sans text-[11px] font-medium cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onBranchVersion(v)}
                            title="Branch checkpoint"
                            className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                          >
                            <GitBranch className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteVersion(v)}
                            title="Delete checkpoint"
                            className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "code" &&
          (isCompactViewport ? (
            <DesktopOnlyGate
              featureName="Inkscape & Plain SVG XML Inspector"
              description="Inspecting raw multi-layer SVG XML trees and path geometry is optimized for desktop monitors (1024px+)."
              onSwitchToCanvas={onSwitchToCanvasMobile}
              onSwitchToAtlas={onSwitchToAtlasMobile}
              onOpenExport={() => setActiveTab("export")}
            />
          ) : (
            <div className="space-y-3 h-full flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-full p-0.5">
                  <button
                    type="button"
                    onClick={() => setCodeFlavor("inkscape")}
                    className={`px-3 py-1 text-[11px] font-medium rounded-full cursor-pointer ${
                      codeFlavor === "inkscape"
                        ? "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]"
                        : "text-[var(--md-on-surface-variant)]"
                    }`}
                  >
                    Inkscape XML
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeFlavor("plain")}
                    className={`px-3 py-1 text-[11px] font-medium rounded-full cursor-pointer ${
                      codeFlavor === "plain"
                        ? "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]"
                        : "text-[var(--md-on-surface-variant)]"
                    }`}
                  >
                    Plain Web SVG
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(codePreview, "svg-code")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-[11px] font-medium cursor-pointer"
                >
                  {copiedKey === "svg-code" ? (
                    <Check className="w-3.5 h-3.5 text-[var(--md-tertiary)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === "svg-code" ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <pre className="flex-1 rounded-2xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] p-3 font-mono text-[11px] leading-relaxed text-[var(--md-on-surface)] overflow-auto max-h-[60vh] whitespace-pre-wrap break-all">
                {codePreview.slice(0, 18000)}
                {codePreview.length > 18000 ? "\n\n<!-- Truncated in preview -->" : ""}
              </pre>
            </div>
          ))}

        {activeTab === "export" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="block text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                Vector, Raster &amp; Backup Files
              </span>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    downloadInkscapeSvg(project.svg, project.title);
                    onNotify("Downloaded Inkscape SVG");
                  }}
                  className="w-full min-h-[44px] px-4 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold hover:opacity-95 flex items-center justify-between cursor-pointer"
                >
                  <span>Inkscape Editable SVG</span>
                  <span className="font-mono text-[10px] opacity-85">.svg</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadPlainSvg(project.svg, project.title);
                    onNotify("Downloaded Plain Web SVG");
                  }}
                  className="w-full min-h-[44px] px-4 rounded-2xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] text-xs font-medium flex items-center justify-between cursor-pointer"
                >
                  <span>Plain Optimized Web SVG</span>
                  <span className="font-mono text-[10px] text-[var(--md-on-surface-variant)]">
                    .svg
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onExportBundle}
                  className="w-full min-h-[44px] px-4 rounded-2xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] text-xs font-medium flex items-center justify-between cursor-pointer"
                >
                  <span>Full Project + History Bundle</span>
                  <span className="font-mono text-[10px] text-[var(--md-on-surface-variant)]">
                    .aetherproj.json
                  </span>
                </button>
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 4].map((scale) => (
                    <button
                      key={scale}
                      type="button"
                      onClick={() =>
                        downloadPngFromSvg(
                          project.svg,
                          project.title,
                          scale,
                          project.stats?.targetSize || 512,
                          project.focusMode === "game-asset"
                        )
                          .then(() => onNotify(`Downloaded ${scale}x PNG`))
                          .catch(() => onNotify("PNG export failed"))
                      }
                      className="min-h-[40px] rounded-xl bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-mono text-xs font-medium tabular-nums cursor-pointer"
                    >
                      PNG {scale}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="border-t border-[var(--md-outline-variant)] pt-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                  Engine &amp; Framework Snippets
                </span>
                <button
                  type="button"
                  onClick={onOpenSandbox}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium text-[var(--md-primary)] hover:bg-[var(--md-primary-container)]/50 cursor-pointer"
                >
                  <Gamepad2 className="w-3.5 h-3.5" />
                  <span>{isCompactViewport ? "2D Sandbox (Desktop)" : "2D Sandbox"}</span>
                </button>
              </div>

              <select
                value={engineSnippet}
                onChange={(e) => setEngineSnippet(e.target.value)}
                className="w-full min-h-[40px] rounded-xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] px-3 py-2 text-xs text-[var(--md-on-surface)] focus:outline-none"
              >
                <option value="react">React SVG Component (.tsx)</option>
                <option value="godot">Godot 4 Sprite2D (.tscn)</option>
                <option value="unity">Unity Vector / Sprite Guide</option>
                <option value="phaser">Phaser 3 / 4 Scene</option>
                <option value="pixi">PixiJS v8 Texture</option>
                <option value="three">Three.js Billboard</option>
                <option value="kaplay">Kaplay 2D Actor</option>
                <option value="canvas">HTML5 Canvas 2D Loop</option>
              </select>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => handleCopy(getSnippetText(), "engine-snippet")}
                  className="absolute top-2.5 right-2.5 px-3 py-1 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-[11px] font-medium cursor-pointer"
                >
                  {copiedKey === "engine-snippet" ? "Copied" : "Copy"}
                </button>
                <pre className="rounded-2xl bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] p-3 font-mono text-[11px] text-[var(--md-on-surface)] overflow-auto max-h-56 whitespace-pre-wrap break-all">
                  {getSnippetText().slice(0, 6000)}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
