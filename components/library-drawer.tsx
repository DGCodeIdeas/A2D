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

  const scopeItems = [
    { id: "all" as const, label: "All", count: combinedSaved.length, Icon: Folder },
    {
      id: "starred" as const,
      label: "Starred",
      count: combinedSaved.filter((p) => p.starred).length,
      Icon: Star,
    },
    { id: "cloud" as const, label: "Cloud", count: cloudProjects.length, Icon: Cloud },
    { id: "local" as const, label: "Local", count: localProjects.length, Icon: HardDrive },
    { id: "templates" as const, label: "Starters", count: STARTER_TEMPLATES.length, Icon: Sparkles },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-5xl h-[92vh] sm:h-[86vh] bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-t-[28px] sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--md-outline)]/40 mx-auto mt-2.5 shrink-0" />

        {/* Modal Header */}
        <div className="min-h-[56px] px-4 sm:px-5 border-b border-[var(--md-outline-variant)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-display text-sm sm:text-base font-semibold text-[var(--md-on-surface)] truncate">
              Project Hub &amp; Asset Packs
            </h2>
            <span className="hidden sm:inline font-mono text-xs tabular-nums text-[var(--md-on-surface-variant)]">
              {combinedSaved.length} saved &middot; {folders.length} packs
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Import Bundle</span>
              <span className="sm:hidden">Import</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close project hub"
              className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mobile Scope Horizontal Chip Scroller (< md) */}
        <div className="md:hidden px-3 py-2 border-b border-[var(--md-outline-variant)] bg-[var(--md-surface-low)] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {scopeItems.map(({ id, label, count, Icon }) => {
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
                className={`min-h-[36px] px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  active
                    ? "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]"
                    : "bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
                <span className="font-mono text-[10px] tabular-nums opacity-75">{count}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 flex overflow-hidden">
          {/* Desktop Left Rail: Scopes & Folders (>= md) */}
          <div className="hidden md:flex w-56 shrink-0 border-r border-[var(--md-outline-variant)] bg-[var(--md-surface-low)] flex-col overflow-y-auto p-3 space-y-4">
            <div className="space-y-1">
              {scopeItems.map(({ id, label, count, Icon }) => {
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
                    className={`w-full px-3 py-2 rounded-full text-xs flex items-center justify-between cursor-pointer transition-colors ${
                      active
                        ? "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-semibold"
                        : "text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums opacity-80">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[var(--md-outline-variant)] pt-3 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                  Folders / Packs
                </span>
                <button
                  type="button"
                  onClick={() => setAddingFolder((v) => !v)}
                  title="New folder"
                  className="p-1 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4" />
                </button>
              </div>

              {addingFolder && (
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
                  className="w-full bg-[var(--md-surface-lowest)] border border-[var(--md-primary)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-on-surface)] focus:outline-none"
                />
              )}

              {folders.length === 0 ? (
                <p className="text-[11px] text-[var(--md-on-surface-variant)] px-1">
                  No folders yet.
                </p>
              ) : (
                <div className="space-y-1">
                  {folders.map((folder) => {
                    const count = combinedSaved.filter((p) => p.folderId === folder.id).length;
                    const active = selectedFolderId === folder.id;
                    return (
                      <div
                        key={folder.id}
                        className={`group flex items-center justify-between px-2.5 py-1.5 rounded-full text-xs cursor-pointer ${
                          active
                            ? "bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-medium"
                            : "text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)]"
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
                          <span className="font-mono text-[10px] tabular-nums opacity-75">
                            {count}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedFolderId === folder.id) setSelectedFolderId(null);
                              onDeleteFolder(folder.id);
                            }}
                            title="Delete folder"
                            className="opacity-0 group-hover:opacity-100 hover:text-[var(--md-error)] cursor-pointer"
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
              <div className="mt-auto rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] p-3 space-y-2.5">
                <p className="text-[11px] text-[var(--md-on-surface-variant)] leading-relaxed">
                  Sign in with Google to sync folders, projects &amp; checkpoints across devices.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full min-h-[38px] rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Stage: Search, Filters & Project Grid */}
          <div className="flex-1 flex flex-col overflow-hidden bg-[var(--md-surface)]">
            <div className="p-3 border-b border-[var(--md-outline-variant)] bg-[var(--md-surface-low)] flex flex-wrap items-center gap-2 shrink-0">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, prompt, notes, or #tag..."
                  className="w-full min-h-[40px] bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-full pl-9 pr-3.5 py-1.5 text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 focus:outline-none focus:border-[var(--md-primary)]"
                />
              </div>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as AssetType | "all")}
                className="min-h-[38px] bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-full px-3 py-1 text-xs text-[var(--md-on-surface)]"
              >
                <option value="all">All Types</option>
                <option value="vector">Vector &amp; SVG</option>
                <option value="game-asset">2D Game Asset</option>
                <option value="sprite-atlas">Sprite Atlas</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ProjectStatus | "all")}
                className="min-h-[38px] bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-full px-3 py-1 text-xs text-[var(--md-on-surface)]"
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
                className="min-h-[38px] bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-full px-3 py-1 text-xs text-[var(--md-on-surface)]"
              >
                <option value="updated">Sort: Updated</option>
                <option value="title">Sort: Name A–Z</option>
                <option value="paths">Sort: Path Count</option>
              </select>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5">
              {scopeTab === "cloud" && loadingCloud ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-24 rounded-2xl bg-[var(--md-surface-low)] border border-[var(--md-outline-variant)] animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredList.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <p className="text-sm font-medium text-[var(--md-on-surface)]">
                    No matching projects found
                  </p>
                  <p className="text-xs text-[var(--md-on-surface-variant)]">
                    Try clearing filters or save your active canvas with Ctrl+S.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {filteredList.map((item) => {
                    const isChecked = selectedIds.includes(item.id);
                    const folderName = folders.find((f) => f.id === item.folderId)?.name;
                    const isTemplate =
                      scopeTab === "templates" || item.storageSource === "template";
                    return (
                      <div
                        key={item.id}
                        className={`group rounded-2xl bg-[var(--md-surface-low)] border p-3 flex items-center gap-3 transition-colors ${
                          isChecked
                            ? "border-[var(--md-primary)]"
                            : "border-[var(--md-outline-variant)] hover:border-[var(--md-outline)]"
                        }`}
                      >
                        {!isTemplate && (
                          <button
                            type="button"
                            onClick={() => toggleSelected(item.id)}
                            className="min-w-[32px] min-h-[32px] flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] shrink-0 cursor-pointer"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-[var(--md-primary)]" />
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
                          className="w-16 h-16 rounded-xl canvas-checkerboard border border-[var(--md-outline-variant)] shrink-0 overflow-hidden flex items-center justify-center p-1 cursor-pointer [&_svg]:w-full [&_svg]:h-full"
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
                            <span className="text-xs font-semibold text-[var(--md-on-surface)] truncate">
                              {item.title}
                            </span>
                            {item.storageSource === "cloud" ? (
                              <Cloud className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                            ) : item.storageSource === "local" ? (
                              <HardDrive className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0" />
                            ) : null}
                          </div>

                          <div className="text-[11px] text-[var(--md-on-surface-variant)] truncate mt-0.5">
                            {item.prompt || item.pipeline}
                          </div>

                          <div className="font-mono text-[10px] tabular-nums text-[var(--md-on-surface-variant)] mt-1 flex items-center gap-1.5 truncate">
                            <span className="capitalize text-[var(--md-on-surface)]">
                              {item.status || "draft"}
                            </span>
                            <span>&middot;</span>
                            <span>
                              {item.stats?.layerCount || 1}L / {item.stats?.pathCount || 0}P
                            </span>
                            {folderName && (
                              <>
                                <span>&middot;</span>
                                <span className="truncate">{folderName}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          {!isTemplate && (
                            <button
                              type="button"
                              onClick={() => onToggleStar(item)}
                              title="Star project"
                              className={`p-2 rounded-full hover:bg-[var(--md-surface-high)] cursor-pointer ${
                                item.starred
                                  ? "text-amber-500"
                                  : "text-[var(--md-on-surface-variant)]"
                              }`}
                            >
                              <Star
                                className={`w-4 h-4 ${item.starred ? "fill-amber-400" : ""}`}
                              />
                            </button>
                          )}
                          {!isTemplate && item.storageSource === "local" && user && (
                            <button
                              type="button"
                              onClick={() => onSyncLocalToCloud(item)}
                              title="Push local draft to Cloud"
                              className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                            >
                              <CloudUpload className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDuplicateProject(item)}
                            title="Duplicate copy"
                            className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          {!isTemplate && (
                            <button
                              type="button"
                              onClick={() => onDeleteProjects([item])}
                              title="Delete"
                              className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedProjects.length > 0 && (
              <div className="min-h-[52px] px-4 py-2 border-t border-[var(--md-outline-variant)] bg-[var(--md-surface-container)] flex items-center justify-between gap-2 flex-wrap shrink-0">
                <span className="text-xs font-semibold text-[var(--md-on-surface)]">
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
                    className="min-h-[34px] bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-full px-3 text-xs text-[var(--md-on-surface)]"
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
                    className="min-h-[34px] bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-full px-3 text-xs text-[var(--md-on-surface)]"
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
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-medium cursor-pointer"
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
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-full bg-[var(--md-error-container)] text-[var(--md-on-error-container)] text-xs font-medium cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-xs text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] px-2 cursor-pointer"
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
