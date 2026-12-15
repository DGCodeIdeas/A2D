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
}: InspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<"layers" | "versions" | "code" | "export">("layers");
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
    <aside className="w-full lg:w-[290px] xl:w-[316px] shrink-0 h-full bg-[#111214] border-l border-white/[0.08] flex flex-col overflow-hidden">
      {/* Segmented Inspector Tabs */}
      <div className="p-2.5 border-b border-white/[0.06]">
        <div className="grid grid-cols-4 bg-[#09090B] border border-white/[0.08] rounded-md p-0.5">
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
              className={`py-1.5 text-[11px] font-medium rounded-[4px] flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                activeTab === id
                  ? "bg-[#18181B] text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {activeTab === "layers" && (
          <>
            {/* Active Layer Opacity / Blend Mode / Stroke Properties */}
            {activeLayer && (
              <div className="rounded-md bg-[#09090B] border border-white/[0.08] p-2.5 space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-zinc-200 truncate">
                    Active: {activeLayer.label}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {Math.round((activeLayer.opacity ?? 1) * 100)}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[10px] text-zinc-400">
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
                      className="w-full rounded bg-[#18181B] border border-white/[0.1] px-1.5 py-1 text-[11px] text-zinc-200 capitalize"
                    >
                      {BLEND_MODES.map((bm) => (
                        <option key={bm} value={bm} className="bg-[#18181B]">
                          {bm}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-[10px] text-zinc-400">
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
                      className="w-full graphite-slider mt-1.5"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06] text-[10px] text-zinc-400">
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
                      className="w-4 h-4 rounded border border-white/15 bg-transparent cursor-pointer"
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
                    className="w-12 bg-[#18181B] border border-white/[0.1] rounded px-1.5 py-0.5 font-mono text-[10px] text-zinc-200"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateSvg(duplicateLayer(project.svg, activeLayer.id), true)}
                    title="Duplicate layer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#18181B] border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <CopyPlus className="w-3 h-3" />
                    <span>Dup</span>
                  </button>
                </div>
              </div>
            )}

            {/* Global Palette Swatch Replacer */}
            {project.palette.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-400">
                    Palette ({project.palette.length})
                  </span>
                  <span className="text-[10px] text-zinc-500">Click to swap</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {project.palette.map((hex) => (
                    <label
                      key={hex}
                      title={`Recolor ${hex}`}
                      className="relative w-5 h-5 rounded border border-white/15 cursor-pointer overflow-hidden hover:scale-105 transition-transform"
                      style={{ backgroundColor: hex }}
                    >
                      <input
                        type="color"
                        value={hex}
                        onChange={(e) =>
                          onUpdateSvg(replaceGlobalColor(project.svg, hex, e.target.value), true)
                        }
                        className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Inkscape Layer Stack */}
            <div className="space-y-2 border-t border-white/[0.06] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-400">
                  Layers ({project.layers.length})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={project.layers.length <= 1}
                    onClick={() => onUpdateSvg(flattenVisibleLayers(project.svg), true)}
                    title="Flatten visible layers"
                    className="px-1.5 py-0.5 rounded text-[10px] text-zinc-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-30 cursor-pointer"
                  >
                    Flatten
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSvg(addEmptyLayer(project.svg), true)}
                    title="Add new layer"
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.1] text-[10px] text-zinc-200 hover:text-white cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New</span>
                  </button>
                </div>
              </div>

              {project.layers.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">
                  No layer groups in SVG yet.
                </p>
              ) : (
                <div className="space-y-1">
                  {project.layers.map((layer, index) => {
                    const isEditing = editingLayerId === layer.id;
                    const isSelected = activeLayer?.id === layer.id;
                    return (
                      <div
                        key={layer.id}
                        onClick={() => onSelectLayer(layer.id)}
                        className={`group rounded-md border px-2 py-1.5 transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#18181B] border-white/25"
                            : layer.visible
                            ? "bg-[#09090B] border-white/[0.07] hover:border-white/[0.15]"
                            : "bg-[#09090B]/40 border-white/[0.04] opacity-55"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateSvg(toggleLayerVisibility(project.svg, layer.id), true);
                            }}
                            title={layer.visible ? "Hide layer" : "Show layer"}
                            className="text-zinc-400 hover:text-zinc-100 shrink-0 cursor-pointer"
                          >
                            {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateSvg(toggleLayerLock(project.svg, layer.id), true);
                            }}
                            title={layer.locked ? "Unlock layer" : "Lock layer"}
                            className={`shrink-0 cursor-pointer ${
                              layer.locked ? "text-amber-400" : "text-zinc-600 hover:text-zinc-300"
                            }`}
                          >
                            {layer.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                          </button>

                          <label
                            title="Recolor layer fills"
                            onClick={(e) => e.stopPropagation()}
                            className="relative w-3.5 h-3.5 rounded-sm border border-white/20 shrink-0 cursor-pointer overflow-hidden"
                            style={{ backgroundColor: layer.color }}
                          >
                            <input
                              type="color"
                              value={layer.color}
                              onChange={(e) =>
                                onUpdateSvg(recolorLayerFills(project.svg, layer.id, e.target.value), true)
                              }
                              className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                            />
                          </label>

                          <div className="flex-1 min-w-0">
                            {isEditing ? (
                              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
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
                                  className="w-full bg-[#09090B] border border-white/20 rounded px-1.5 py-0.5 text-xs text-zinc-100 focus:outline-none"
                                />
                                <button type="button" onClick={() => commitRename(layer.id)} className="text-emerald-400 cursor-pointer">
                                  <Check className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <div
                                onDoubleClick={() => {
                                  setEditingLayerId(layer.id);
                                  setLabelDraft(layer.label);
                                }}
                                title="Double-click to rename inkscape:label"
                                className="text-xs text-zinc-200 truncate"
                              >
                                {layer.label}
                              </div>
                            )}
                          </div>

                          <span className="font-mono text-[10px] tabular-nums text-zinc-500 shrink-0">
                            {layer.pathCount}
                          </span>
                        </div>

                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center justify-end gap-0.5 mt-1 pt-1 border-t border-white/[0.04] opacity-75 group-hover:opacity-100"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLayerId(layer.id);
                              setLabelDraft(layer.label);
                            }}
                            title="Rename"
                            className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => onUpdateSvg(moveLayerOrder(project.svg, layer.id, "down"), true)}
                            title="Move backward"
                            className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={index === project.layers.length - 1}
                            onClick={() => onUpdateSvg(moveLayerOrder(project.svg, layer.id, "up"), true)}
                            title="Move forward"
                            className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => onUpdateSvg(mergeLayerDown(project.svg, layer.id), true)}
                            title="Merge down"
                            className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] disabled:opacity-25 cursor-pointer"
                          >
                            <Merge className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={project.layers.length <= 1}
                            onClick={() => onUpdateSvg(deleteLayer(project.svg, layer.id), true)}
                            title="Delete layer"
                            className="p-1 rounded text-zinc-500 hover:text-red-400 hover:bg-white/[0.06] disabled:opacity-25 cursor-pointer"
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
        )}

        {activeTab === "versions" && (
          <div className="space-y-4">
            {/* Project Details, Status, Folder, Tags & Notes */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-400">Project Details</span>
                <button
                  type="button"
                  onClick={() => onUpdateProjectMeta({ starred: !project.starred })}
                  title="Star / Pin project"
                  className={`inline-flex items-center gap-1 text-[11px] cursor-pointer ${
                    project.starred ? "text-amber-400" : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${project.starred ? "fill-amber-400" : ""}`} />
                  <span>{project.starred ? "Starred" : "Star"}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[10px] text-zinc-400">
                  <span>Workflow Status</span>
                  <select
                    value={project.status || "draft"}
                    onChange={(e) =>
                      onUpdateProjectMeta({ status: e.target.value as ProjectStatus })
                    }
                    className="w-full rounded bg-[#09090B] border border-white/[0.09] px-2 py-1.5 text-xs text-zinc-200"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.id} value={s.id} className="bg-[#18181B]">
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[10px] text-zinc-400">
                  <span>Folder / Pack</span>
                  <select
                    value={project.folderId || ""}
                    onChange={(e) =>
                      onUpdateProjectMeta({ folderId: e.target.value || null })
                    }
                    className="w-full rounded bg-[#09090B] border border-white/[0.09] px-2 py-1.5 text-xs text-zinc-200"
                  >
                    <option value="" className="bg-[#18181B]">Unfiled</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id} className="bg-[#18181B]">
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Tags */}
              <div className="space-y-1.5">
                <label className="block text-[10px] text-zinc-400">Tags</label>
                <div className="flex gap-1">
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
                    className="flex-1 rounded bg-[#09090B] border border-white/[0.09] px-2 py-1 text-xs text-zinc-200 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="px-2 py-1 rounded bg-[#18181B] border border-white/[0.1] text-xs text-zinc-200 hover:text-white cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {(project.tags?.length || 0) > 0 && (
                  <div className="flex flex-wrap gap-1.5 text-[11px] text-zinc-400">
                    {project.tags?.map((t) => (
                      <span key={t} className="inline-flex items-center gap-1 border-b border-white/15 pb-0.5">
                        #{t}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProjectMeta({
                              tags: (project.tags || []).filter((x) => x !== t),
                            })
                          }
                          className="text-zinc-600 hover:text-zinc-200 cursor-pointer"
                        >
                          &times;
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <label className="block space-y-1 text-[10px] text-zinc-400">
                <span>Production Notes</span>
                <textarea
                  rows={2}
                  value={project.notes || ""}
                  onChange={(e) => onUpdateProjectMeta({ notes: e.target.value })}
                  placeholder="Animation notes, palette specs, export checklist..."
                  className="w-full rounded bg-[#09090B] border border-white/[0.09] px-2 py-1.5 text-xs text-zinc-200 focus:outline-none resize-y"
                />
              </label>
            </div>

            {/* Version Checkpoints */}
            <div className="border-t border-white/[0.06] pt-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-400">
                  Version Checkpoints ({versions.length})
                </span>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={checkpointLabel}
                  onChange={(e) => setCheckpointLabel(e.target.value)}
                  placeholder={`v${versions.length + 1} · Checkpoint label...`}
                  className="flex-1 rounded bg-[#09090B] border border-white/[0.09] px-2 py-1.5 text-xs text-zinc-200 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const label =
                      checkpointLabel.trim() || `v${versions.length + 1} Checkpoint`;
                    void onCreateCheckpoint(label);
                    setCheckpointLabel("");
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-zinc-200 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>

              {loadingVersions ? (
                <p className="text-xs text-zinc-500 py-4 text-center">Loading history...</p>
              ) : versions.length === 0 ? (
                <p className="text-[11px] text-zinc-500 py-3 text-center">
                  Save named checkpoints to roll back or branch non-destructively anytime.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {versions.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-md bg-[#09090B] border border-white/[0.08] p-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-zinc-200 truncate">
                          {v.label}
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-zinc-500 shrink-0">
                          {new Date(v.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono tabular-nums">
                        <span>
                          {v.layerCount} layers &middot; {v.pathCount} paths
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onRestoreVersion(v)}
                            title="Restore checkpoint to active canvas"
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onBranchVersion(v)}
                            title="Branch checkpoint into a new copy"
                            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                          >
                            <GitBranch className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteVersion(v)}
                            title="Delete checkpoint"
                            className="p-1 rounded text-zinc-500 hover:text-red-400 hover:bg-white/[0.06] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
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

        {activeTab === "code" && (
          <div className="space-y-3 h-full flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex bg-[#09090B] border border-white/[0.08] rounded-md p-0.5">
                <button
                  type="button"
                  onClick={() => setCodeFlavor("inkscape")}
                  className={`px-2 py-1 text-[11px] font-medium rounded-[4px] cursor-pointer ${
                    codeFlavor === "inkscape"
                      ? "bg-[#18181B] text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Inkscape XML
                </button>
                <button
                  type="button"
                  onClick={() => setCodeFlavor("plain")}
                  className={`px-2 py-1 text-[11px] font-medium rounded-[4px] cursor-pointer ${
                    codeFlavor === "plain"
                      ? "bg-[#18181B] text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Plain Web SVG
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(codePreview, "svg-code")}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#18181B] border border-white/[0.09] text-[11px] text-zinc-200 hover:text-white cursor-pointer"
              >
                {copiedKey === "svg-code" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedKey === "svg-code" ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <pre className="flex-1 rounded-md bg-[#09090B] border border-white/[0.08] p-2.5 font-mono text-[11px] leading-relaxed text-zinc-300 overflow-auto max-h-[60vh] whitespace-pre-wrap break-all">
              {codePreview.slice(0, 18000)}
              {codePreview.length > 18000 ? "\n\n<!-- Truncated in preview -->" : ""}
            </pre>
          </div>
        )}

        {activeTab === "export" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="block text-[11px] font-medium text-zinc-400">
                Vector, Raster &amp; Backup Files
              </span>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    downloadInkscapeSvg(project.svg, project.title);
                    onNotify("Downloaded Inkscape SVG");
                  }}
                  className="w-full px-3 py-2 rounded-md bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-zinc-200 flex items-center justify-between cursor-pointer"
                >
                  <span>Inkscape Editable SVG</span>
                  <span className="font-mono text-[10px]">.svg</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadPlainSvg(project.svg, project.title);
                    onNotify("Downloaded Plain Web SVG");
                  }}
                  className="w-full px-3 py-2 rounded-md bg-[#09090B] border border-white/[0.09] text-zinc-200 hover:border-white/20 text-xs font-medium flex items-center justify-between cursor-pointer"
                >
                  <span>Plain Optimized Web SVG</span>
                  <span className="font-mono text-[10px] text-zinc-500">.svg</span>
                </button>
                <button
                  type="button"
                  onClick={onExportBundle}
                  className="w-full px-3 py-2 rounded-md bg-[#09090B] border border-white/[0.09] text-zinc-200 hover:border-white/20 text-xs font-medium flex items-center justify-between cursor-pointer"
                >
                  <span>Full Project + History Bundle</span>
                  <span className="font-mono text-[10px] text-zinc-500">.aetherproj.json</span>
                </button>
                <div className="grid grid-cols-3 gap-1.5">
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
                      className="py-1.5 rounded-md bg-[#09090B] border border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/20 font-mono text-[11px] tabular-nums cursor-pointer"
                    >
                      PNG {scale}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="border-t border-white/[0.06] pt-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-400">
                  Engine &amp; Framework Snippets
                </span>
                <button
                  type="button"
                  onClick={onOpenSandbox}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-200 hover:text-white cursor-pointer"
                >
                  <Gamepad2 className="w-3 h-3" />
                  <span>2D Sandbox</span>
                </button>
              </div>

              <select
                value={engineSnippet}
                onChange={(e) => setEngineSnippet(e.target.value)}
                className="w-full rounded-md bg-[#09090B] border border-white/[0.09] px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none"
              >
                <option value="react" className="bg-[#18181B]">React SVG Component (.tsx)</option>
                <option value="godot" className="bg-[#18181B]">Godot 4 Sprite2D (.tscn)</option>
                <option value="unity" className="bg-[#18181B]">Unity Vector / Sprite Guide</option>
                <option value="phaser" className="bg-[#18181B]">Phaser 3 / 4 Scene</option>
                <option value="pixi" className="bg-[#18181B]">PixiJS v8 Texture</option>
                <option value="three" className="bg-[#18181B]">Three.js Billboard</option>
                <option value="kaplay" className="bg-[#18181B]">Kaplay 2D Actor</option>
                <option value="canvas" className="bg-[#18181B]">HTML5 Canvas 2D Loop</option>
              </select>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => handleCopy(getSnippetText(), "engine-snippet")}
                  className="absolute top-2 right-2 px-2 py-1 rounded bg-[#18181B] border border-white/[0.1] text-[10px] text-zinc-200 hover:text-white cursor-pointer"
                >
                  {copiedKey === "engine-snippet" ? "Copied" : "Copy"}
                </button>
                <pre className="rounded-md bg-[#09090B] border border-white/[0.08] p-2.5 font-mono text-[11px] text-zinc-300 overflow-auto max-h-56 whitespace-pre-wrap break-all">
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
