"use client";

import React, { useState, useRef, useEffect } from "react";
import type { User } from "firebase/auth";
import {
  PanelLeft,
  PanelRight,
  FolderOpen,
  Gamepad2,
  Download,
  Save,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Undo2,
  Redo2,
  FlipHorizontal2,
  FlipVertical2,
  Trash2,
  Copy,
  LogIn,
  LogOut,
  ChevronDown,
  BookmarkPlus,
} from "lucide-react";
import type { CanvasTool, StudioProject, ToolDrawOptions } from "@/lib/vector-types";

export type ExtendedCanvasViewMode = "vector" | "split" | "source" | "atlas";

interface StudioHeaderProps {
  project: StudioProject;
  folderName?: string;
  isDirty: boolean;
  lastSavedAt: number | null;
  onChangeTitle: (title: string) => void;
  viewMode: ExtendedCanvasViewMode;
  onChangeViewMode: (mode: ExtendedCanvasViewMode) => void;
  hasSourceImage: boolean;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showRulers: boolean;
  onToggleRulers: () => void;
  snapToGrid: boolean;
  onToggleSnap: () => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;

  // Undo / Redo & Selection
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  activeTool: CanvasTool;
  toolOptions: ToolDrawOptions;
  onChangeToolOptions: (next: ToolDrawOptions) => void;
  selectedElementIds: string[];
  selectedElementInfo: {
    id: string;
    tagName: string;
    fill: string;
    stroke: string;
    strokeWidth: number;
    opacity: number;
  } | null;
  hasClipboard: boolean;

  // Menu Actions
  onNewProjectDialog: () => void;
  onOpenLibrary: () => void;
  onTriggerImportFile: () => void;
  onSaveProject: () => void;
  onSaveAsCopy: () => void;
  onCreateCheckpoint: () => void;
  onRevertToSaved: () => void;
  onExportBundle: () => void;
  recentProjects: StudioProject[];
  onSelectProject: (p: StudioProject) => void;
  onOpenSandbox: () => void;

  onCutSelection: () => void;
  onCopySelection: () => void;
  onPasteSelection: () => void;
  onDuplicateSelection: () => void;
  onDeleteSelection: () => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onSelectSimilarColor: () => void;

  onOpenCanvasSize: () => void;
  onOpenColorAdjust: () => void;
  onTrimCanvas: () => void;
  onCenterArtwork: () => void;
  onFlipCanvas: (axis: "horizontal" | "vertical") => void;
  onRotateCanvas: (deg: 90 | -90 | 180) => void;

  onAddLayer: () => void;
  onDuplicateActiveLayer: () => void;
  onMergeActiveLayerDown: () => void;
  onFlattenVisibleLayers: () => void;
  onMoveSelectionZ: (dir: "forward" | "backward") => void;
  onUpdateSelectedStyle: (patch: {
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
  }) => void;

  isSaving: boolean;
  onExportInkscapeSvg: () => void;
  onExportPlainSvg: () => void;
  onExportPng: (scale: number) => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

type TopMenuKey = "file" | "edit" | "image" | "layer" | "select" | "view" | "atlas" | null;

export function StudioHeader({
  project,
  folderName,
  isDirty,
  lastSavedAt,
  onChangeTitle,
  viewMode,
  onChangeViewMode,
  hasSourceImage,
  zoom,
  onZoomIn,
  onZoomOut,
  onResetView,
  showGrid,
  onToggleGrid,
  showRulers,
  onToggleRulers,
  snapToGrid,
  onToggleSnap,
  sidebarOpen,
  onToggleSidebar,
  inspectorOpen,
  onToggleInspector,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  activeTool,
  toolOptions,
  onChangeToolOptions,
  selectedElementIds,
  selectedElementInfo,
  hasClipboard,
  onNewProjectDialog,
  onOpenLibrary,
  onTriggerImportFile,
  onSaveProject,
  onSaveAsCopy,
  onCreateCheckpoint,
  onRevertToSaved,
  onExportBundle,
  recentProjects,
  onSelectProject,
  onOpenSandbox,
  onCutSelection,
  onCopySelection,
  onPasteSelection,
  onDuplicateSelection,
  onDeleteSelection,
  onSelectAll,
  onDeselectAll,
  onSelectSimilarColor,
  onOpenCanvasSize,
  onOpenColorAdjust,
  onTrimCanvas,
  onCenterArtwork,
  onFlipCanvas,
  onRotateCanvas,
  onAddLayer,
  onDuplicateActiveLayer,
  onMergeActiveLayerDown,
  onFlattenVisibleLayers,
  onMoveSelectionZ,
  onUpdateSelectedStyle,
  isSaving,
  onExportInkscapeSvg,
  onExportPlainSvg,
  onExportPng,
  user,
  authReady,
  onSignIn,
  onSignOut,
}: StudioHeaderProps) {
  const [openMenu, setOpenMenu] = useState<TopMenuKey>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const menuBarRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuBarRef.current && !menuBarRef.current.contains(t)) {
        setOpenMenu(null);
      }
      if (exportRef.current && !exportRef.current.contains(t)) {
        setExportMenuOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(t)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const runMenuAction = (fn: () => void) => {
    setOpenMenu(null);
    fn();
  };

  const savedTimeLabel = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="shrink-0 bg-[#111214] border-b border-white/[0.08] select-none z-30">
      {/* Row 1: Application Menu Bar + Document Title + Primary Actions */}
      <header className="h-10 px-2.5 flex items-center justify-between gap-2 border-b border-white/[0.06]">
        {/* Left: Rail toggle, Logo, Photoshop-style App Menus, Title */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            title="Toggle left studio panel"
            className={`hidden lg:inline-flex items-center justify-center w-7 h-7 rounded-md transition-colors cursor-pointer ${
              sidebarOpen
                ? "text-zinc-200 bg-white/[0.07]"
                : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05]"
            }`}
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-1.5 pr-2 border-r border-white/[0.08] shrink-0">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-zinc-100" aria-hidden="true">
              <path d="M4 18L12 4L20 18H4Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
              <circle cx="12" cy="13.5" r="2" fill="currentColor" />
            </svg>
            <span className="font-display font-semibold text-xs tracking-tight text-zinc-100 hidden sm:inline">
              Graphite
            </span>
          </div>

          {/* Desktop Application Menu Bar */}
          <nav ref={menuBarRef} className="hidden md:flex items-center gap-0.5 relative">
            {/* FILE */}
            <div className="relative">
              <MenuTrigger label="File" active={openMenu === "file"} onClick={() => setOpenMenu(openMenu === "file" ? null : "file")} />
              {openMenu === "file" && (
                <MenuDropdown>
                  <MenuItem label="New Blank / Preset..." shortcut="Ctrl+N" onClick={() => runMenuAction(onNewProjectDialog)} />
                  <MenuItem label="Open Project Hub..." shortcut="Ctrl+O" onClick={() => runMenuAction(onOpenLibrary)} />
                  <MenuItem label="Import SVG or Image..." onClick={() => runMenuAction(onTriggerImportFile)} />
                  {recentProjects.length > 0 && (
                    <div className="py-1 border-y border-white/[0.06] my-1">
                      <div className="px-3 py-0.5 text-[10px] text-zinc-500">Recent Files</div>
                      {recentProjects.slice(0, 4).map((rp) => (
                        <button
                          key={rp.id}
                          type="button"
                          onClick={() => runMenuAction(() => onSelectProject(rp))}
                          className="w-full text-left px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/[0.07] hover:text-white truncate cursor-pointer"
                        >
                          {rp.title}
                        </button>
                      ))}
                    </div>
                  )}
                  <MenuDivider />
                  <MenuItem label="Save" shortcut="Ctrl+S" onClick={() => runMenuAction(onSaveProject)} />
                  <MenuItem label="Save As Copy..." shortcut="Ctrl+Shift+S" onClick={() => runMenuAction(onSaveAsCopy)} />
                  <MenuItem label="Save Version Checkpoint..." onClick={() => runMenuAction(onCreateCheckpoint)} />
                  <MenuItem label="Revert to Saved" onClick={() => runMenuAction(onRevertToSaved)} />
                  <MenuDivider />
                  <MenuItem label="Export Inkscape SVG" onClick={() => runMenuAction(onExportInkscapeSvg)} />
                  <MenuItem label="Export Plain SVG" onClick={() => runMenuAction(onExportPlainSvg)} />
                  <MenuItem label="Export PNG (2x)" onClick={() => runMenuAction(() => onExportPng(2))} />
                  <MenuItem label="Backup Project (.aetherproj.json)" onClick={() => runMenuAction(onExportBundle)} />
                </MenuDropdown>
              )}
            </div>

            {/* EDIT */}
            <div className="relative">
              <MenuTrigger label="Edit" active={openMenu === "edit"} onClick={() => setOpenMenu(openMenu === "edit" ? null : "edit")} />
              {openMenu === "edit" && (
                <MenuDropdown>
                  <MenuItem label="Undo" shortcut="Ctrl+Z" disabled={!canUndo} onClick={() => runMenuAction(onUndo)} />
                  <MenuItem label="Redo" shortcut="Ctrl+Shift+Z" disabled={!canRedo} onClick={() => runMenuAction(onRedo)} />
                  <MenuDivider />
                  <MenuItem label="Cut Selection" shortcut="Ctrl+X" disabled={selectedElementIds.length === 0} onClick={() => runMenuAction(onCutSelection)} />
                  <MenuItem label="Copy Selection" shortcut="Ctrl+C" disabled={selectedElementIds.length === 0} onClick={() => runMenuAction(onCopySelection)} />
                  <MenuItem label="Paste" shortcut="Ctrl+V" disabled={!hasClipboard} onClick={() => runMenuAction(onPasteSelection)} />
                  <MenuItem label="Duplicate Selection" shortcut="Ctrl+D" disabled={selectedElementIds.length === 0} onClick={() => runMenuAction(onDuplicateSelection)} />
                  <MenuItem label="Delete Selection" shortcut="Del" disabled={selectedElementIds.length === 0} onClick={() => runMenuAction(onDeleteSelection)} />
                  <MenuDivider />
                  <MenuItem label="Hue / Saturation / Recolor..." onClick={() => runMenuAction(onOpenColorAdjust)} />
                </MenuDropdown>
              )}
            </div>

            {/* IMAGE / CANVAS */}
            <div className="relative">
              <MenuTrigger label="Image" active={openMenu === "image"} onClick={() => setOpenMenu(openMenu === "image" ? null : "image")} />
              {openMenu === "image" && (
                <MenuDropdown>
                  <MenuItem label="Canvas Size..." onClick={() => runMenuAction(onOpenCanvasSize)} />
                  <MenuItem label="Trim Canvas to Artwork" onClick={() => runMenuAction(onTrimCanvas)} />
                  <MenuItem label="Center Artwork in Frame" onClick={() => runMenuAction(onCenterArtwork)} />
                  <MenuDivider />
                  <MenuItem label="Flip Canvas Horizontal" onClick={() => runMenuAction(() => onFlipCanvas("horizontal"))} />
                  <MenuItem label="Flip Canvas Vertical" onClick={() => runMenuAction(() => onFlipCanvas("vertical"))} />
                  <MenuItem label="Rotate 90° Clockwise" onClick={() => runMenuAction(() => onRotateCanvas(90))} />
                  <MenuItem label="Rotate 90° Counter-CW" onClick={() => runMenuAction(() => onRotateCanvas(-90))} />
                  <MenuItem label="Rotate 180°" onClick={() => runMenuAction(() => onRotateCanvas(180))} />
                  <MenuDivider />
                  <MenuItem label="Color Adjustments (HSL)..." onClick={() => runMenuAction(onOpenColorAdjust)} />
                </MenuDropdown>
              )}
            </div>

            {/* LAYER */}
            <div className="relative">
              <MenuTrigger label="Layer" active={openMenu === "layer"} onClick={() => setOpenMenu(openMenu === "layer" ? null : "layer")} />
              {openMenu === "layer" && (
                <MenuDropdown>
                  <MenuItem label="New Layer" shortcut="Ctrl+Shift+N" onClick={() => runMenuAction(onAddLayer)} />
                  <MenuItem label="Duplicate Top Layer" onClick={() => runMenuAction(onDuplicateActiveLayer)} />
                  <MenuItem label="Merge Top Layer Down" onClick={() => runMenuAction(onMergeActiveLayerDown)} />
                  <MenuItem label="Flatten Visible Layers" onClick={() => runMenuAction(onFlattenVisibleLayers)} />
                  <MenuDivider />
                  <MenuItem label="Bring Selection Forward" disabled={selectedElementIds.length === 0} onClick={() => runMenuAction(() => onMoveSelectionZ("forward"))} />
                  <MenuItem label="Send Selection Backward" disabled={selectedElementIds.length === 0} onClick={() => runMenuAction(() => onMoveSelectionZ("backward"))} />
                </MenuDropdown>
              )}
            </div>

            {/* SELECT */}
            <div className="relative">
              <MenuTrigger label="Select" active={openMenu === "select"} onClick={() => setOpenMenu(openMenu === "select" ? null : "select")} />
              {openMenu === "select" && (
                <MenuDropdown>
                  <MenuItem label="Select All Shapes" shortcut="Ctrl+A" onClick={() => runMenuAction(onSelectAll)} />
                  <MenuItem label="Deselect" shortcut="Esc" disabled={selectedElementIds.length === 0} onClick={() => runMenuAction(onDeselectAll)} />
                  <MenuItem label="Select Similar Fill Color" disabled={!selectedElementInfo || selectedElementInfo.fill === "none"} onClick={() => runMenuAction(onSelectSimilarColor)} />
                </MenuDropdown>
              )}
            </div>

            {/* VIEW */}
            <div className="relative">
              <MenuTrigger label="View" active={openMenu === "view"} onClick={() => setOpenMenu(openMenu === "view" ? null : "view")} />
              {openMenu === "view" && (
                <MenuDropdown>
                  <MenuItem label="Zoom In" shortcut="Ctrl+=" onClick={() => runMenuAction(onZoomIn)} />
                  <MenuItem label="Zoom Out" shortcut="Ctrl+-" onClick={() => runMenuAction(onZoomOut)} />
                  <MenuItem label="Reset View (100%)" shortcut="Ctrl+0" onClick={() => runMenuAction(onResetView)} />
                  <MenuDivider />
                  <MenuItem label={`${showRulers ? "✓ " : ""}Canvas Rulers`} onClick={() => runMenuAction(onToggleRulers)} />
                  <MenuItem label={`${showGrid ? "✓ " : ""}Transparency Checkerboard`} onClick={() => runMenuAction(onToggleGrid)} />
                  <MenuItem label={`${snapToGrid ? "✓ " : ""}Snap & Center Guides`} onClick={() => runMenuAction(onToggleSnap)} />
                  <MenuDivider />
                  <MenuItem label="Vector Canvas" onClick={() => runMenuAction(() => onChangeViewMode("vector"))} />
                  <MenuItem label="Sprite Atlas Studio" onClick={() => runMenuAction(() => onChangeViewMode("atlas"))} />
                </MenuDropdown>
              )}
            </div>

            {/* ATLAS */}
            <div className="relative">
              <MenuTrigger label="Atlas" active={openMenu === "atlas"} onClick={() => setOpenMenu(openMenu === "atlas" ? null : "atlas")} />
              {openMenu === "atlas" && (
                <MenuDropdown>
                  <MenuItem label="Open Sprite Atlas Studio" onClick={() => runMenuAction(() => onChangeViewMode("atlas"))} />
                  <MenuItem label="Open 2D Physics Sandbox" onClick={() => runMenuAction(onOpenSandbox)} />
                </MenuDropdown>
              )}
            </div>
          </nav>

          {/* Editable Document Title & Dirty Cue */}
          <div className="flex items-center gap-1 min-w-0 pl-1 border-l border-white/[0.08]">
            {folderName && (
              <span className="hidden xl:inline text-[11px] text-zinc-500 truncate max-w-[110px]">
                {folderName} /
              </span>
            )}
            <input
              type="text"
              value={project.title}
              onChange={(e) => onChangeTitle(e.target.value)}
              aria-label="Project title"
              maxLength={120}
              className="bg-transparent text-xs font-medium text-zinc-200 hover:text-white focus:text-white px-1.5 py-0.5 rounded border border-transparent hover:border-white/[0.08] focus:border-white/20 focus:bg-[#18181B] focus:outline-none w-28 sm:w-36 lg:w-44 truncate transition-colors"
            />
            <span className="hidden xl:inline text-[11px] font-mono tabular-nums text-zinc-500 whitespace-nowrap">
              {isDirty ? "Unsaved" : savedTimeLabel ? `Saved ${savedTimeLabel}` : ""}
            </span>
          </div>
        </div>

        {/* Right: Quick Studio Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onCreateCheckpoint}
            title="Save version checkpoint"
            className="hidden xl:inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Checkpoint</span>
          </button>

          <button
            type="button"
            onClick={onOpenLibrary}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Projects</span>
          </button>

          <button
            type="button"
            onClick={onOpenSandbox}
            title="2D Game Physics Sandbox"
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Gamepad2 className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden xl:inline">Sandbox</span>
          </button>

          <button
            type="button"
            onClick={onSaveProject}
            disabled={isSaving}
            title={user ? "Save to Cloud & Local (Ctrl+S)" : "Save Locally (Ctrl+S)"}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium text-zinc-200 bg-[#18181B] hover:bg-zinc-800 border border-white/[0.1] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden sm:inline">{isSaving ? "Saving..." : isDirty ? "Save*" : "Save"}</span>
          </button>

          {/* Export Dropdown */}
          <div className="relative" ref={exportRef}>
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-zinc-100 text-zinc-950 hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {exportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-56 bg-[#18181B] border border-white/[0.1] rounded-lg shadow-xl py-1 z-50">
                <button
                  type="button"
                  onClick={() => {
                    onExportInkscapeSvg();
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.07] flex items-center justify-between cursor-pointer"
                >
                  <span>Inkscape Editable SVG</span>
                  <span className="font-mono text-[10px] text-zinc-500">.svg</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onExportPlainSvg();
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.07] flex items-center justify-between cursor-pointer"
                >
                  <span>Plain Web SVG</span>
                  <span className="font-mono text-[10px] text-zinc-500">.svg</span>
                </button>
                <div className="my-1 border-t border-white/[0.06]" />
                {[1, 2, 4].map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => {
                      onExportPng(scale);
                      setExportMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.07] flex items-center justify-between cursor-pointer"
                  >
                    <span>Transparent PNG ({scale}x)</span>
                    <span className="font-mono text-[10px] text-zinc-500">.png</span>
                  </button>
                ))}
                <div className="my-1 border-t border-white/[0.06]" />
                <button
                  type="button"
                  onClick={() => {
                    onExportBundle();
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.07] flex items-center justify-between cursor-pointer"
                >
                  <span>Project Bundle Backup</span>
                  <span className="font-mono text-[10px] text-zinc-500">.json</span>
                </button>
              </div>
            )}
          </div>

          {authReady && (
            <div className="relative" ref={accountRef}>
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((v) => !v)}
                    title={user.email || "Signed in"}
                    className="w-7 h-7 rounded-full border border-white/[0.15] overflow-hidden bg-zinc-800 flex items-center justify-center text-[11px] font-semibold text-zinc-200 cursor-pointer"
                  >
                    {user.photoURL ? (
                      <img src={user.photoURL} alt={user.displayName || "Account"} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : (
                      (user.displayName?.[0] || user.email?.[0] || "U").toUpperCase()
                    )}
                  </button>
                  {accountMenuOpen && (
                    <div className="absolute right-0 mt-1.5 w-52 bg-[#18181B] border border-white/[0.1] rounded-lg shadow-xl p-2 z-50 space-y-2">
                      <div className="px-2 py-1 border-b border-white/[0.06]">
                        <div className="text-xs font-medium text-zinc-100 truncate">{user.displayName || "Creator"}</div>
                        <div className="text-[11px] text-zinc-400 truncate">{user.email}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSignOut();
                          setAccountMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs text-zinc-300 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  title="Sign in with Google for Cloud Sync"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.06] border border-white/[0.08] cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-zinc-400" />
                  <span className="hidden xl:inline">Sign In</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onToggleInspector}
            title="Toggle right inspector"
            className={`hidden lg:inline-flex items-center justify-center w-7 h-7 rounded-md transition-colors cursor-pointer ${
              inspectorOpen
                ? "text-zinc-200 bg-white/[0.07]"
                : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05]"
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Row 2: Contextual Tool Options Strip + Workspace Mode Switch */}
      <div className="h-9 px-3 flex items-center justify-between gap-3 bg-[#0E0F12] overflow-x-auto">
        {/* Left: Undo/Redo + Active Tool / Selection Properties */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-0.5 pr-2 border-r border-white/[0.08]">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo (Ctrl+Z)"
              className="w-6 h-6 inline-flex items-center justify-center rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] disabled:opacity-25 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title="Redo (Ctrl+Shift+Z)"
              className="w-6 h-6 inline-flex items-center justify-center rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] disabled:opacity-25 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {viewMode === "atlas" ? (
            <span className="text-[11px] text-zinc-400">
              Sprite Atlas Studio &middot; Parse multi-row prompts, lock character anchor, normalize foot baselines &amp; export
            </span>
          ) : selectedElementIds.length > 0 && selectedElementInfo ? (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="font-mono text-zinc-300">
                {selectedElementIds.length > 1
                  ? `${selectedElementIds.length} selected`
                  : `<${selectedElementInfo.tagName}>`}
              </span>
              <label className="inline-flex items-center gap-1 text-zinc-400 cursor-pointer">
                <span>Fill</span>
                <input
                  type="color"
                  value={selectedElementInfo.fill === "none" ? "#A1A1AA" : selectedElementInfo.fill}
                  onChange={(e) => onUpdateSelectedStyle({ fill: e.target.value })}
                  className="w-5 h-5 rounded border border-white/15 bg-transparent cursor-pointer"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-zinc-400 cursor-pointer">
                <span>Stroke</span>
                <input
                  type="color"
                  value={selectedElementInfo.stroke === "none" ? "#FAFAFA" : selectedElementInfo.stroke}
                  onChange={(e) =>
                    onUpdateSelectedStyle({
                      stroke: e.target.value,
                      strokeWidth: Math.max(1, selectedElementInfo.strokeWidth),
                    })
                  }
                  className="w-5 h-5 rounded border border-white/15 bg-transparent cursor-pointer"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-zinc-400">
                <span>W</span>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={selectedElementInfo.strokeWidth}
                  onChange={(e) =>
                    onUpdateSelectedStyle({ strokeWidth: Number(e.target.value) || 0 })
                  }
                  className="w-11 bg-[#18181B] border border-white/[0.1] rounded px-1 py-0.5 font-mono text-[11px] text-zinc-200"
                />
              </label>
              <button
                type="button"
                onClick={onSelectSimilarColor}
                title="Select all shapes with this fill color"
                className="px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
              >
                Similar Color
              </button>
              <button
                type="button"
                onClick={onDuplicateSelection}
                title="Duplicate (Ctrl+D)"
                className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onDeleteSelection}
                title="Delete (Del)"
                className="p-1 rounded text-zinc-400 hover:text-red-400 hover:bg-white/[0.06] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-zinc-400 capitalize font-medium">{activeTool.replace("-", " ")} Tool</span>
              <label className="inline-flex items-center gap-1 text-zinc-400 cursor-pointer">
                <span>Fill</span>
                <input
                  type="color"
                  value={toolOptions.fill === "none" ? "#A1A1AA" : toolOptions.fill}
                  onChange={(e) => onChangeToolOptions({ ...toolOptions, fill: e.target.value })}
                  className="w-4 h-4 rounded border border-white/15 bg-transparent cursor-pointer"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-zinc-400 cursor-pointer">
                <span>Stroke</span>
                <input
                  type="color"
                  value={toolOptions.stroke === "none" ? "#FAFAFA" : toolOptions.stroke}
                  onChange={(e) => onChangeToolOptions({ ...toolOptions, stroke: e.target.value })}
                  className="w-4 h-4 rounded border border-white/15 bg-transparent cursor-pointer"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-zinc-400">
                <span>W</span>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={toolOptions.strokeWidth}
                  onChange={(e) =>
                    onChangeToolOptions({ ...toolOptions, strokeWidth: Number(e.target.value) || 0 })
                  }
                  className="w-11 bg-[#18181B] border border-white/[0.1] rounded px-1 py-0.5 font-mono text-[11px] text-zinc-200"
                />
              </label>
              {activeTool === "round-rect" && (
                <label className="inline-flex items-center gap-1 text-zinc-400">
                  <span>R</span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={toolOptions.cornerRadius}
                    onChange={(e) =>
                      onChangeToolOptions({ ...toolOptions, cornerRadius: Number(e.target.value) || 0 })
                    }
                    className="w-11 bg-[#18181B] border border-white/[0.1] rounded px-1 py-0.5 font-mono text-[11px] text-zinc-200"
                  />
                </label>
              )}
              {activeTool === "text" && (
                <label className="inline-flex items-center gap-1 text-zinc-400">
                  <span>Size</span>
                  <input
                    type="number"
                    min={8}
                    max={160}
                    value={toolOptions.fontSize}
                    onChange={(e) =>
                      onChangeToolOptions({ ...toolOptions, fontSize: Number(e.target.value) || 24 })
                    }
                    className="w-12 bg-[#18181B] border border-white/[0.1] rounded px-1 py-0.5 font-mono text-[11px] text-zinc-200"
                  />
                </label>
              )}
              <div className="hidden xl:inline-flex items-center gap-0.5 pl-1 border-l border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => onFlipCanvas("horizontal")}
                  title="Flip Canvas Horizontal"
                  className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onFlipCanvas("vertical")}
                  title="Flip Canvas Vertical"
                  className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onOpenCanvasSize}
                  title="Canvas Size"
                  className="px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                >
                  {project.stats?.targetWidth || project.stats?.targetSize || 512}&times;
                  {project.stats?.targetHeight || project.stats?.targetSize || 512}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Mode Switcher + Zoom */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center bg-[#09090B] border border-white/[0.08] rounded p-0.5">
            {(["vector", "split", "source", "atlas"] as ExtendedCanvasViewMode[]).map((mode) => {
              const disabled = (mode === "split" || mode === "source") && !hasSourceImage;
              const active = viewMode === mode;
              const label =
                mode === "vector"
                  ? "Vector"
                  : mode === "split"
                  ? "Split"
                  : mode === "source"
                  ? "Source"
                  : "Sprite Atlas";
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChangeViewMode(mode)}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded-[3px] transition-colors whitespace-nowrap ${
                    disabled
                      ? "text-zinc-600 cursor-not-allowed"
                      : active
                      ? "bg-[#18181B] text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {viewMode !== "atlas" && (
            <div className="inline-flex items-center bg-[#09090B] border border-white/[0.08] rounded px-1 py-0.5 gap-0.5">
              <button type="button" onClick={onZoomOut} title="Zoom Out" className="w-5 h-5 inline-flex items-center justify-center rounded text-zinc-400 hover:text-white cursor-pointer">
                <ZoomOut className="w-3 h-3" />
              </button>
              <span className="font-mono text-[10px] tabular-nums text-zinc-300 w-9 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button type="button" onClick={onZoomIn} title="Zoom In" className="w-5 h-5 inline-flex items-center justify-center rounded text-zinc-400 hover:text-white cursor-pointer">
                <ZoomIn className="w-3 h-3" />
              </button>
              <button type="button" onClick={onResetView} title="Reset Zoom" className="w-5 h-5 inline-flex items-center justify-center rounded text-zinc-400 hover:text-white cursor-pointer">
                <Maximize2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MenuTrigger({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-2 py-1 rounded text-xs transition-colors cursor-pointer whitespace-nowrap ${
        active
          ? "bg-[#18181B] text-white"
          : "text-zinc-300 hover:text-white hover:bg-white/[0.06]"
      }`}
    >
      {label}
    </button>
  );
}

function MenuDropdown({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute left-0 top-full mt-1 w-64 bg-[#18181B] border border-white/[0.1] rounded-lg shadow-2xl py-1.5 z-50">
      {children}
    </div>
  );
}

function MenuDivider() {
  return <div className="my-1 border-t border-white/[0.07]" />;
}

function MenuItem({
  label,
  shortcut,
  disabled,
  onClick,
}: {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-4 transition-colors ${
        disabled
          ? "text-zinc-600 cursor-not-allowed"
          : "text-zinc-200 hover:bg-white/[0.08] hover:text-white cursor-pointer"
      }`}
    >
      <span className="truncate">{label}</span>
      {shortcut && (
        <span className="font-mono text-[10px] text-zinc-500 shrink-0">{shortcut}</span>
      )}
    </button>
  );
}
