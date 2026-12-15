"use client";

import React, { useState, useMemo, useRef } from "react";
import type { User } from "firebase/auth";
import {
  X,
  Cloud,
  HardDrive,
  Sparkles,
  Trash2,
  LogIn,
  Search,
  Folder,
  FolderPlus,
  Star,
  Copy,
  Upload,
  Download,
  CheckSquare,
  Square,
  CloudUpload,
} from "lucide-react";
import { sanitizeSvg } from "@/lib/svg-sanitizer";
import { STARTER_TEMPLATES } from "@/lib/preset-assets";
import type {
  AssetType,
  ProjectFolder,
  ProjectStatus,
  StudioProject,
} from "@/lib/vector-types";

interface LibraryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onSignIn: () => void;
  cloudProjects: StudioProject[];
  localProjects: StudioProject[];
  folders: ProjectFolder[];
  loadingCloud: boolean;
  onSelectProject: (project: StudioProject) => void;
  onDuplicateProject: (project: StudioProject) => void;
  onSyncLocalToCloud: (project: StudioProject) => void;
  onDeleteProjects: (projects: StudioProject[]) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onBulkMoveToFolder: (projects: StudioProject[], folderId: string | null) => void;
  onBulkChangeStatus: (projects: StudioProject[], status: ProjectStatus) => void;
  onBulkExportBundle: (projects: StudioProject[]) => void;
  onImportBundleText: (rawJson: string) => void;
  onToggleStar: (project: StudioProject) => void;
}

type ScopeTab = "all" | "starred" | "cloud" | "local" | "templates";
type SortBy = "updated" | "title" | "paths";

export function LibraryDrawer({
  isOpen,
  onClose,
  user,
  onSignIn,
  cloudProjects,
  localProjects,
  folders,
  loadingCloud,
  onSelectProject,
  onDuplicateProject,
  onSyncLocalToCloud,
  onDeleteProjects,
  onCreateFolder,
  onDeleteFolder,
  onBulkMoveToFolder,
  onBulkChangeStatus,
  onBulkExportBundle,
  onImportBundleText,
  onToggleStar,
}: LibraryDrawerProps) {
  const [scopeTab, setScopeTab] = useState<ScopeTab>("all");
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | "all">("all");
  const [typeFilter, setTypeFilter] = useState<AssetType | "all">("all");
  const [sortBy, setSortBy] = useState<SortBy>("updated");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [newFolderName, setNewFolderName] = useState("");
  const [addingFolder, setAddingFolder] = useState(false);

  const importInputRef = useRef<HTMLInputElement>(null);

  // Merge cloud & local cleanly (cloud precedence when same ID exists)
  const combinedSaved = useMemo(() => {
    const map = new Map<string, StudioProject>();
    for (const lp of localProjects) map.set(lp.id, lp);
    for (const cp of cloudProjects) map.set(cp.id, cp);
    return Array.from(map.values());
  }, [cloudProjects, localProjects]);

  const filteredList = useMemo(() => {
    let base: StudioProject[] = [];
    if (scopeTab === "templates") base = STARTER_TEMPLATES;
    else if (scopeTab === "cloud") base = cloudProjects;
    else if (scopeTab === "local") base = localProjects;
    else if (scopeTab === "starred") base = combinedSaved.filter((p) => p.starred);
    else base = combinedSaved;

    if (selectedFolderId) {
      base = base.filter((p) => p.folderId === selectedFolderId);
    }

    if (statusFilter !== "all") {
      base = base.filter((p) => (p.status || "draft") === statusFilter);
    }

    if (typeFilter !== "all") {
      base = base.filter(
        (p) =>
          (p.assetType || (p.focusMode === "game-asset" ? "game-asset" : "vector")) ===
          typeFilter
      );
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      base = base.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.prompt || "").toLowerCase().includes(q) ||
          (p.notes || "").toLowerCase().includes(q) ||
          (p.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }

    return [...base].sort((a, b) => {
      if (Boolean(b.starred) !== Boolean(a.starred) && scopeTab === "all") {
        return Number(Boolean(b.starred)) - Number(Boolean(a.starred));
      }
      if (sortBy === "title") return a.title.localeCompare(b.title);
      if (sortBy === "paths") return (b.stats?.pathCount || 0) - (a.stats?.pathCount || 0);
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, [
    scopeTab,
    cloudProjects,
    localProjects,
    combinedSaved,
    selectedFolderId,
    statusFilter,
    typeFilter,
    searchQuery,
    sortBy,
  ]);

  if (!isOpen) return null;

  const selectedProjects = filteredList.filter((p) => selectedIds.includes(p.id));
  const toggleSelected = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-6">
      <div className="w-full max-w-5xl h-[86vh] bg-[#111214] border border-white/[0.1] rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="h-12 px-4 border-b border-white/[0.08] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-sm font-semibold text-zinc-100">
              Project Hub &amp; Asset Packs
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-zinc-500">
              {combinedSaved.length} saved &middot; {folders.length} packs
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,.aetherproj.json,application/json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const r = new FileReader();
                r.onload = () => {
                  const text = String(r.result || "");
                  if (text) onImportBundleText(text);
                };
                r.readAsText(f);
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#18181B] border border-white/[0.1] text-xs text-zinc-200 hover:text-white cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Bundle</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Two-Pane Browser Body */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Rail: Scopes & Folders */}
          <div className="w-56 shrink-0 border-r border-white/[0.08] bg-[#0E0F12] flex flex-col overflow-y-auto p-3 space-y-4">
            <div className="space-y-0.5">
              {(
                [
                  { id: "all", label: "All Projects", count: combinedSaved.length, Icon: Folder },
                  {
                    id: "starred",
                    label: "Starred",
                    count: combinedSaved.filter((p) => p.starred).length,
                    Icon: Star,
                  },
                  { id: "cloud", label: "Cloud Synced", count: cloudProjects.length, Icon: Cloud },
                  { id: "local", label: "Local Drafts", count: localProjects.length, Icon: HardDrive },
                  { id: "templates", label: "Starters", count: STARTER_TEMPLATES.length, Icon: Sparkles },
                ] as const
              ).map(({ id, label, count, Icon }) => {
                const active = scopeTab === id && !selectedFolderId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setScopeTab(id);
                      setSelectedFolderId(null);
                      setSelectedIds([]);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-md text-xs flex items-center justify-between cursor-pointer transition-colors ${
                      active
                        ? "bg-[#18181B] text-zinc-100 font-medium"
                        : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Folders / Asset Packs */}
            <div className="border-t border-white/[0.06] pt-3 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-medium text-zinc-400">
                  Folders / Packs
                </span>
                <button
                  type="button"
                  onClick={() => setAddingFolder((v) => !v)}
                  title="New folder"
                  className="text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>

              {addingFolder && (
                <div className="flex gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newFolderName.trim()) {
                        onCreateFolder(newFolderName.trim());
                        setNewFolderName("");
                        setAddingFolder(false);
                      }
                      if (e.key === "Escape") setAddingFolder(false);
                    }}
                    placeholder="Pack name..."
                    className="flex-1 bg-[#09090B] border border-white/[0.12] rounded px-2 py-1 text-xs text-zinc-100 focus:outline-none"
                  />
                </div>
              )}

              {folders.length === 0 ? (
                <p className="text-[11px] text-zinc-600 px-1">No folders yet.</p>
              ) : (
                <div className="space-y-0.5">
                  {folders.map((folder) => {
                    const count = combinedSaved.filter((p) => p.folderId === folder.id).length;
                    const active = selectedFolderId === folder.id;
                    return (
                      <div
                        key={folder.id}
                        className={`group flex items-center justify-between px-2 py-1.5 rounded-md text-xs cursor-pointer ${
                          active
                            ? "bg-[#18181B] text-zinc-100 font-medium"
                            : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setScopeTab("all");
                            setSelectedFolderId(folder.id);
                          }}
                          className="flex-1 text-left flex items-center gap-2 min-w-0 cursor-pointer"
                        >
                          <Folder className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{folder.name}</span>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                            {count}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedFolderId === folder.id) setSelectedFolderId(null);
                              onDeleteFolder(folder.id);
                            }}
                            title="Delete folder"
                            className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-400 cursor-pointer"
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

            {!user && (
              <div className="mt-auto rounded-md bg-[#09090B] border border-white/[0.08] p-2.5 space-y-2">
                <p className="text-[11px] text-zinc-400 leading-snug">
                  Sign in with Google to sync folders, projects &amp; checkpoints across devices.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full py-1.5 rounded bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Stage: Search, Filters, Grid & Bulk Action Bar */}
          <div className="flex-1 flex flex-col overflow-hidden bg-[#09090B]">
            {/* Filter Toolbar */}
            <div className="p-3 border-b border-white/[0.07] bg-[#111214]/50 flex flex-wrap items-center gap-2 shrink-0">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, prompt, notes, or #tag..."
                  className="w-full bg-[#09090B] border border-white/[0.1] rounded-md pl-8 pr-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-white/25"
                />
              </div>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as AssetType | "all")}
                className="bg-[#09090B] border border-white/[0.1] rounded-md px-2 py-1.5 text-xs text-zinc-300"
              >
                <option value="all">All Types</option>
                <option value="vector">Vector &amp; SVG</option>
                <option value="game-asset">2D Game Asset</option>
                <option value="sprite-atlas">Sprite Atlas</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ProjectStatus | "all")}
                className="bg-[#09090B] border border-white/[0.1] rounded-md px-2 py-1.5 text-xs text-zinc-300"
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="in-progress">In Progress</option>
                <option value="review">Review</option>
                <option value="approved">Approved</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortBy)}
                className="bg-[#09090B] border border-white/[0.1] rounded-md px-2 py-1.5 text-xs text-zinc-300"
              >
                <option value="updated">Sort: Updated</option>
                <option value="title">Sort: Name A–Z</option>
                <option value="paths">Sort: Path Count</option>
              </select>
            </div>

            {/* Project Grid */}
            <div className="flex-1 overflow-y-auto p-3.5">
              {scopeTab === "cloud" && loadingCloud ? (
                <div className="py-16 text-center text-xs text-zinc-500">
                  Loading cloud library...
                </div>
              ) : filteredList.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <p className="text-xs text-zinc-400">No matching projects found.</p>
                  <p className="text-[11px] text-zinc-600">
                    Try clearing filters or save your active canvas with Ctrl+S.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {filteredList.map((item) => {
                    const isChecked = selectedIds.includes(item.id);
                    const folderName = folders.find((f) => f.id === item.folderId)?.name;
                    const isTemplate = scopeTab === "templates" || item.storageSource === "template";
                    return (
                      <div
                        key={item.id}
                        className={`group rounded-lg bg-[#111214] border p-2.5 flex items-center gap-3 transition-colors ${
                          isChecked
                            ? "border-sky-400/60"
                            : "border-white/[0.07] hover:border-white/[0.18]"
                        }`}
                      >
                        {!isTemplate && (
                          <button
                            type="button"
                            onClick={() => toggleSelected(item.id)}
                            className="text-zinc-500 hover:text-zinc-200 shrink-0 cursor-pointer"
                            title="Select for batch action"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-sky-400" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        )}

                        <div
                          onClick={() => {
                            onSelectProject(item);
                            onClose();
                          }}
                          className="w-16 h-16 rounded bg-[#09090B] border border-white/[0.06] shrink-0 overflow-hidden flex items-center justify-center p-1 cursor-pointer [&_svg]:w-full [&_svg]:h-full"
                        >
                          {item.thumbnailDataUrl ? (
                            <img
                              src={item.thumbnailDataUrl}
                              alt={item.title}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <div
                              className="w-full h-full flex items-center justify-center [&_svg]:w-full [&_svg]:h-full"
                              dangerouslySetInnerHTML={{ __html: sanitizeSvg(item.svg) }}
                            />
                          )}
                        </div>

                        <div
                          onClick={() => {
                            onSelectProject(item);
                            onClose();
                          }}
                          className="flex-1 min-w-0 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-medium text-zinc-100 truncate">
                              {item.title}
                            </span>
                            {item.storageSource === "cloud" ? (
                              <Cloud className="w-3 h-3 text-sky-400 shrink-0" />
                            ) : item.storageSource === "local" ? (
                              <HardDrive className="w-3 h-3 text-zinc-500 shrink-0" />
                            ) : null}
                          </div>

                          <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                            {item.prompt || item.pipeline}
                          </div>

                          {/* Zero-pill typographic metadata line */}
                          <div className="font-mono text-[10px] tabular-nums text-zinc-500 mt-1 flex items-center gap-1.5 truncate">
                            <span className="capitalize text-zinc-400">
                              {item.status || "draft"}
                            </span>
                            <span>&middot;</span>
                            <span>{item.stats?.layerCount || 1}L / {item.stats?.pathCount || 0}P</span>
                            {folderName && (
                              <>
                                <span>&middot;</span>
                                <span className="truncate">{folderName}</span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Card Actions */}
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <div className="flex items-center gap-0.5">
                            {!isTemplate && (
                              <button
                                type="button"
                                onClick={() => onToggleStar(item)}
                                title="Star project"
                                className={`p-1 rounded hover:bg-white/[0.06] cursor-pointer ${
                                  item.starred ? "text-amber-400" : "text-zinc-600 hover:text-zinc-300"
                                }`}
                              >
                                <Star className={`w-3.5 h-3.5 ${item.starred ? "fill-amber-400" : ""}`} />
                              </button>
                            )}
                            {!isTemplate && item.storageSource === "local" && user && (
                              <button
                                type="button"
                                onClick={() => onSyncLocalToCloud(item)}
                                title="Push local draft to Cloud"
                                className="p-1 rounded text-zinc-500 hover:text-sky-400 hover:bg-white/[0.06] cursor-pointer"
                              >
                                <CloudUpload className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDuplicateProject(item)}
                              title="Duplicate copy"
                              className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {!isTemplate && (
                              <button
                                type="button"
                                onClick={() => onDeleteProjects([item])}
                                title="Delete"
                                className="p-1 rounded text-zinc-600 hover:text-red-400 hover:bg-white/[0.06] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bulk Multi-Select Bar */}
            {selectedProjects.length > 0 && (
              <div className="h-12 px-4 border-t border-white/[0.1] bg-[#18181B] flex items-center justify-between gap-3 shrink-0">
                <span className="text-xs font-medium text-zinc-200">
                  {selectedProjects.length} selected
                </span>

                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const val = e.target.value === "__none__" ? null : e.target.value;
                      onBulkMoveToFolder(selectedProjects, val);
                      setSelectedIds([]);
                      e.target.value = "";
                    }}
                    className="bg-[#09090B] border border-white/[0.12] rounded px-2 py-1 text-xs text-zinc-200"
                  >
                    <option value="">Move to Folder...</option>
                    <option value="__none__">Unfiled</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>

                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      onBulkChangeStatus(selectedProjects, e.target.value as ProjectStatus);
                      setSelectedIds([]);
                      e.target.value = "";
                    }}
                    className="bg-[#09090B] border border-white/[0.12] rounded px-2 py-1 text-xs text-zinc-200"
                  >
                    <option value="">Set Status...</option>
                    <option value="draft">Draft</option>
                    <option value="in-progress">In Progress</option>
                    <option value="review">Review</option>
                    <option value="approved">Approved</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      onBulkExportBundle(selectedProjects);
                      setSelectedIds([]);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#09090B] border border-white/[0.12] text-xs text-zinc-200 hover:text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Pack</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onDeleteProjects(selectedProjects);
                      setSelectedIds([]);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-950/90 border border-red-800/70 text-xs text-red-200 hover:bg-red-900 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-xs text-zinc-400 hover:text-white px-2 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
