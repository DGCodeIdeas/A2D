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
  Sun,
  Moon,
  MoreVertical,
  HelpCircle,
  Sparkles,
  FilePlus,
  Upload,
  Lock,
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

  // Theme & Info
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onOpenAbout: () => void;
  onOpenWelcome: () => void;
  onTriggerDesktopOnly: (featureName: string) => void;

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

type TopMenuKey = "file" | "edit" | "image" | "layer" | "select" | "view" | "atlas" | "help" | null;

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
  theme,
  onToggleTheme,
  onOpenAbout,
  onOpenWelcome,
  onTriggerDesktopOnly,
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
  const [mobileOverflowOpen, setMobileOverflowOpen] = useState(false);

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
    <div className="shrink-0 bg-[var(--md-surface-low)] border-b border-[var(--md-outline-variant)] select-none z-30">
      {/* Row 1: M3 Top App Bar */}
      <header className="h-[52px] px-2.5 sm:px-3.5 flex items-center justify-between gap-2">
        {/* Left: Brand, Desktop Menus, Editable Document Title */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            title="Toggle Create Drawer"
            className={`hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors cursor-pointer ${
              sidebarOpen
                ? "bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]"
                : "text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)]"
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          {/* Brand Emblem */}
          <div className="flex items-center gap-2 pr-2.5 lg:border-r border-[var(--md-outline-variant)] shrink-0">
            <img
              src="/app-icon.jpg"
              alt="Aether2D Studio"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-lg object-cover border border-[var(--md-outline-variant)]"
            />
            <span className="font-display font-semibold text-sm tracking-tight text-[var(--md-on-surface)] hidden sm:inline">
              Aether2D
            </span>
          </div>

          {/* Desktop-Only Application Menu Bar (>= 1024px) */}
          <nav ref={menuBarRef} className="hidden lg:flex items-center gap-0.5 relative">
            <div className="relative">
              <MenuTrigger
                label="File"
                active={openMenu === "file"}
                onClick={() => setOpenMenu(openMenu === "file" ? null : "file")}
              />
              {openMenu === "file" && (
                <MenuDropdown>
                  <MenuItem label="New Blank / Preset..." shortcut="Ctrl+N" onClick={() => runMenuAction(onNewProjectDialog)} />
                  <MenuItem label="Open Project Hub..." shortcut="Ctrl+O" onClick={() => runMenuAction(onOpenLibrary)} />
                  <MenuItem label="Import SVG or Image..." onClick={() => runMenuAction(onTriggerImportFile)} />
                  {recentProjects.length > 0 && (
                    <div className="py-1 border-y border-[var(--md-outline-variant)] my-1">
                      <div className="px-3 py-0.5 text-[10px] font-medium text-[var(--md-on-surface-variant)]">
                        Recent Files
                      </div>
                      {recentProjects.slice(0, 4).map((rp) => (
                        <button
                          key={rp.id}
                          type="button"
                          onClick={() => runMenuAction(() => onSelectProject(rp))}
                          className="w-full text-left px-3 py-1.5 text-xs text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] truncate cursor-pointer"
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
                  <MenuItem label="Backup Bundle (.aetherproj.json)" onClick={() => runMenuAction(onExportBundle)} />
                </MenuDropdown>
              )}
            </div>

            <div className="relative">
              <MenuTrigger
                label="Edit"
                active={openMenu === "edit"}
                onClick={() => setOpenMenu(openMenu === "edit" ? null : "edit")}
              />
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

            <div className="relative">
              <MenuTrigger
                label="Image"
                active={openMenu === "image"}
                onClick={() => setOpenMenu(openMenu === "image" ? null : "image")}
              />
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

            <div className="relative">
              <MenuTrigger
                label="Layer"
                active={openMenu === "layer"}
                onClick={() => setOpenMenu(openMenu === "layer" ? null : "layer")}
              />
              {openMenu === "layer" && (
                <MenuDropdown>
                  <MenuItem label="New Layer" onClick={() => runMenuAction(onAddLayer)} />
                  <MenuItem label="Duplicate Top Layer" onClick={() => runMenuAction(onDuplicateActiveLayer)} />
                  <MenuItem label="Merge Top Layer Down" onClick={() => runMenuAction(onMergeActiveLayerDown)} />
                  <MenuItem label="Flatten Visible Layers" onClick={() => runMenuAction(onFlattenVisibleLayers)} />
                  <MenuDivider />
                  <MenuItem label="Bring Selection Forward" disabled={selectedElementIds.length === 0} onClick={() => runMenuAction(() => onMoveSelectionZ("forward"))} />
                  <MenuItem label="Send Selection Backward" disabled={selectedElementIds.length === 0} onClick={() => runMenuAction(() => onMoveSelectionZ("backward"))} />
                </MenuDropdown>
              )}
            </div>

            <div className="relative">
              <MenuTrigger
                label="Select"
                active={openMenu === "select"}
                onClick={() => setOpenMenu(openMenu === "select" ? null : "select")}
              />
              {openMenu === "select" && (
                <MenuDropdown>
                  <MenuItem label="Select All Shapes" shortcut="Ctrl+A" onClick={() => runMenuAction(onSelectAll)} />
                  <MenuItem label="Deselect" shortcut="Esc" disabled={selectedElementIds.length === 0} onClick={() => runMenuAction(onDeselectAll)} />
                  <MenuItem label="Select Similar Fill Color" disabled={!selectedElementInfo || selectedElementInfo.fill === "none"} onClick={() => runMenuAction(onSelectSimilarColor)} />
                </MenuDropdown>
              )}
            </div>

            <div className="relative">
              <MenuTrigger
                label="View"
                active={openMenu === "view"}
                onClick={() => setOpenMenu(openMenu === "view" ? null : "view")}
              />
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

            <div className="relative">
              <MenuTrigger
                label="Atlas"
                active={openMenu === "atlas"}
                onClick={() => setOpenMenu(openMenu === "atlas" ? null : "atlas")}
              />
              {openMenu === "atlas" && (
                <MenuDropdown>
                  <MenuItem label="Open Sprite Atlas Studio" onClick={() => runMenuAction(() => onChangeViewMode("atlas"))} />
                  <MenuItem label="Open 2D Physics Sandbox" onClick={() => runMenuAction(onOpenSandbox)} />
                </MenuDropdown>
              )}
            </div>

            <div className="relative">
              <MenuTrigger
                label="Help"
                active={openMenu === "help"}
                onClick={() => setOpenMenu(openMenu === "help" ? null : "help")}
              />
              {openMenu === "help" && (
                <MenuDropdown>
                  <MenuItem label="Welcome Onboarding Tour" onClick={() => runMenuAction(onOpenWelcome)} />
                  <MenuItem label="Capabilities, Shortcuts & Legal" onClick={() => runMenuAction(onOpenAbout)} />
                </MenuDropdown>
              )}
            </div>
          </nav>

          {/* Editable Document Title & Zero-Pill Save Status */}
          <div className="flex items-center gap-1.5 min-w-0 pl-1.5 lg:border-l border-[var(--md-outline-variant)]">
            {folderName && (
              <span className="hidden xl:inline text-[11px] text-[var(--md-on-surface-variant)] truncate max-w-[100px]">
                {folderName} /
              </span>
            )}
            <input
              type="text"
              value={project.title}
              onChange={(e) => onChangeTitle(e.target.value)}
              aria-label="Project title"
              maxLength={120}
              className="bg-transparent text-xs sm:text-sm font-medium text-[var(--md-on-surface)] px-2 py-1 rounded-lg border border-transparent hover:border-[var(--md-outline-variant)] focus:border-[var(--md-primary)] focus:bg-[var(--md-surface-lowest)] focus:outline-none w-28 sm:w-40 lg:w-44 truncate transition-colors"
            />
            <span className="hidden xl:inline text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] whitespace-nowrap">
              {isDirty ? "Unsaved" : savedTimeLabel ? `Saved ${savedTimeLabel}` : ""}
            </span>
          </div>
        </div>

        {/* Right: Quick M3 Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Theme Switcher */}
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === "dark" ? "Switch to Light Material 3" : "Switch to Dark Material 3"}
            aria-label="Toggle color theme"
            className="min-w-[40px] min-h-[40px] sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)] transition-colors cursor-pointer"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenAbout}
            title="Capabilities, Shortcuts & Legal"
            aria-label="About and capabilities"
            className="hidden sm:inline-flex w-9 h-9 rounded-full items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)] transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onCreateCheckpoint}
            title="Save version checkpoint"
            className="hidden xl:inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-xs font-medium text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] transition-colors cursor-pointer"
          >
            <BookmarkPlus className="w-4 h-4" />
            <span>Checkpoint</span>
          </button>

          <button
            type="button"
            onClick={onOpenLibrary}
            className="hidden md:inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-xs font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] transition-colors cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-[var(--md-on-surface-variant)]" />
            <span>Projects</span>
          </button>

          <button
            type="button"
            onClick={onOpenSandbox}
            title="Desktop 2D Game Physics Sandbox"
            className="hidden lg:inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-xs font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] transition-colors cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4 text-[var(--md-on-surface-variant)]" />
            <span className="hidden xl:inline">Sandbox</span>
          </button>

          <button
            type="button"
            onClick={onSaveProject}
            disabled={isSaving}
            title={user ? "Save to Cloud & Local (Ctrl+S)" : "Save Locally (Ctrl+S)"}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full text-xs font-medium bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:opacity-90 transition-all cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? "Saving..." : isDirty ? "Save*" : "Save"}</span>
          </button>

          {/* Primary M3 Filled Export Button */}
          <div className="relative" ref={exportRef}>
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="min-h-[40px] px-3.5 sm:px-4 rounded-full text-xs font-semibold bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:opacity-95 transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-80" />
            </button>

            {exportMenuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] shadow-xl py-1.5 z-50">
                <button
                  type="button"
                  onClick={() => {
                    onExportInkscapeSvg();
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2.5 text-xs text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] flex items-center justify-between cursor-pointer"
                >
                  <span>Inkscape Editable SVG</span>
                  <span className="font-mono text-[10px] text-[var(--md-on-surface-variant)]">.svg</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onExportPlainSvg();
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2.5 text-xs text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] flex items-center justify-between cursor-pointer"
                >
                  <span>Plain Web SVG</span>
                  <span className="font-mono text-[10px] text-[var(--md-on-surface-variant)]">.svg</span>
                </button>
                <div className="my-1 border-t border-[var(--md-outline-variant)]" />
                {[1, 2, 4].map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => {
                      onExportPng(scale);
                      setExportMenuOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] flex items-center justify-between cursor-pointer"
                  >
                    <span>Transparent PNG ({scale}x)</span>
                    <span className="font-mono text-[10px] text-[var(--md-on-surface-variant)]">.png</span>
                  </button>
                ))}
                <div className="my-1 border-t border-[var(--md-outline-variant)]" />
                <button
                  type="button"
                  onClick={() => {
                    onExportBundle();
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2.5 text-xs text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] flex items-center justify-between cursor-pointer"
                >
                  <span>Project Bundle Backup</span>
                  <span className="font-mono text-[10px] text-[var(--md-on-surface-variant)]">.json</span>
                </button>
              </div>
            )}
          </div>

          {/* Account */}
          {authReady && (
            <div className="relative hidden sm:block" ref={accountRef}>
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((v) => !v)}
                    title={user.email || "Signed in"}
                    className="w-9 h-9 rounded-full border border-[var(--md-outline-variant)] overflow-hidden bg-[var(--md-primary-container)] flex items-center justify-center text-xs font-semibold text-[var(--md-on-primary-container)] cursor-pointer"
                  >
                    {user.photoURL ? (
                      <img src={user.photoURL} alt={user.displayName || "Account"} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : (
                      (user.displayName?.[0] || user.email?.[0] || "U").toUpperCase()
                    )}
                  </button>
                  {accountMenuOpen && (
                    <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] shadow-xl p-2 z-50 space-y-2">
                      <div className="px-2.5 py-1.5 border-b border-[var(--md-outline-variant)]">
                        <div className="text-xs font-semibold text-[var(--md-on-surface)] truncate">
                          {user.displayName || "Creator"}
                        </div>
                        <div className="text-[11px] text-[var(--md-on-surface-variant)] truncate">
                          {user.email}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSignOut();
                          setAccountMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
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
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-xs font-medium text-[var(--md-on-surface)] border border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                >
                  <LogIn className="w-4 h-4 text-[var(--md-on-surface-variant)]" />
                  <span className="hidden xl:inline">Sign In</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onToggleInspector}
            title="Toggle Inspector Sheet"
            className={`hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors cursor-pointer ${
              inspectorOpen
                ? "bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]"
                : "text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-high)]"
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>

          {/* Mobile & Tablet Overflow Menu Sheet Trigger */}
          <button
            type="button"
            onClick={() => setMobileOverflowOpen(true)}
            aria-label="Open studio menu"
            className="lg:hidden min-w-[40px] min-h-[40px] rounded-full inline-flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Row 2: Desktop-Only Contextual Options & Workspace Switcher (>= lg) */}
      <div className="hidden lg:flex h-10 px-3.5 items-center justify-between gap-3 bg-[var(--md-surface)] border-t border-[var(--md-outline-variant)] overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 pr-2 border-r border-[var(--md-outline-variant)]">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo (Ctrl+Z)"
              className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] disabled:opacity-30 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title="Redo (Ctrl+Shift+Z)"
              className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] disabled:opacity-30 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {viewMode === "atlas" ? (
            <span className="text-xs text-[var(--md-on-surface-variant)]">
              Sprite Atlas Studio &middot; Parse multi-row prompts, lock anchor, align baselines &amp; export
            </span>
          ) : selectedElementIds.length > 0 && selectedElementInfo ? (
            <div className="flex items-center gap-2.5 text-xs">
              <span className="font-mono text-[var(--md-primary)] font-medium">
                {selectedElementIds.length > 1
                  ? `${selectedElementIds.length} selected`
                  : `<${selectedElementInfo.tagName}>`}
              </span>
              <label className="inline-flex items-center gap-1.5 text-[var(--md-on-surface-variant)] cursor-pointer">
                <span>Fill</span>
                <input
                  type="color"
                  value={selectedElementInfo.fill === "none" ? "#A1A1AA" : selectedElementInfo.fill}
                  onChange={(e) => onUpdateSelectedStyle({ fill: e.target.value })}
                  className="w-5 h-5 rounded-md border border-[var(--md-outline-variant)] bg-transparent cursor-pointer"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-[var(--md-on-surface-variant)] cursor-pointer">
                <span>Stroke</span>
                <input
                  type="color"
                  value={selectedElementInfo.stroke === "none" ? "#4338CA" : selectedElementInfo.stroke}
                  onChange={(e) =>
                    onUpdateSelectedStyle({
                      stroke: e.target.value,
                      strokeWidth: Math.max(1, selectedElementInfo.strokeWidth),
                    })
                  }
                  className="w-5 h-5 rounded-md border border-[var(--md-outline-variant)] bg-transparent cursor-pointer"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-[var(--md-on-surface-variant)]">
                <span>W</span>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={selectedElementInfo.strokeWidth}
                  onChange={(e) =>
                    onUpdateSelectedStyle({ strokeWidth: Number(e.target.value) || 0 })
                  }
                  className="w-12 bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-lg px-1.5 py-0.5 font-mono text-[11px] text-[var(--md-on-surface)]"
                />
              </label>
              <button
                type="button"
                onClick={onSelectSimilarColor}
                className="px-2.5 py-1 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-[11px] font-medium cursor-pointer"
              >
                Similar Color
              </button>
              <button
                type="button"
                onClick={onDuplicateSelection}
                title="Duplicate (Ctrl+D)"
                className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onDeleteSelection}
                title="Delete (Del)"
                className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] hover:bg-[var(--md-surface-high)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 text-xs">
              <span className="text-[var(--md-on-surface)] capitalize font-medium">
                {activeTool.replace("-", " ")} Tool
              </span>
              <label className="inline-flex items-center gap-1 text-[var(--md-on-surface-variant)] cursor-pointer">
                <span>Fill</span>
                <input
                  type="color"
                  value={toolOptions.fill === "none" ? "#A1A1AA" : toolOptions.fill}
                  onChange={(e) => onChangeToolOptions({ ...toolOptions, fill: e.target.value })}
                  className="w-4 h-4 rounded border border-[var(--md-outline-variant)] bg-transparent cursor-pointer"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-[var(--md-on-surface-variant)] cursor-pointer">
                <span>Stroke</span>
                <input
                  type="color"
                  value={toolOptions.stroke === "none" ? "#4338CA" : toolOptions.stroke}
                  onChange={(e) => onChangeToolOptions({ ...toolOptions, stroke: e.target.value })}
                  className="w-4 h-4 rounded border border-[var(--md-outline-variant)] bg-transparent cursor-pointer"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-[var(--md-on-surface-variant)]">
                <span>W</span>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={toolOptions.strokeWidth}
                  onChange={(e) =>
                    onChangeToolOptions({ ...toolOptions, strokeWidth: Number(e.target.value) || 0 })
                  }
                  className="w-12 bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-lg px-1.5 py-0.5 font-mono text-[11px] text-[var(--md-on-surface)]"
                />
              </label>
              {activeTool === "round-rect" && (
                <label className="inline-flex items-center gap-1 text-[var(--md-on-surface-variant)]">
                  <span>R</span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={toolOptions.cornerRadius}
                    onChange={(e) =>
                      onChangeToolOptions({ ...toolOptions, cornerRadius: Number(e.target.value) || 0 })
                    }
                    className="w-12 bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-lg px-1.5 py-0.5 font-mono text-[11px] text-[var(--md-on-surface)]"
                  />
                </label>
              )}
              {activeTool === "text" && (
                <label className="inline-flex items-center gap-1 text-[var(--md-on-surface-variant)]">
                  <span>Size</span>
                  <input
                    type="number"
                    min={8}
                    max={160}
                    value={toolOptions.fontSize}
                    onChange={(e) =>
                      onChangeToolOptions({ ...toolOptions, fontSize: Number(e.target.value) || 24 })
                    }
                    className="w-12 bg-[var(--md-surface-lowest)] border border-[var(--md-outline-variant)] rounded-lg px-1.5 py-0.5 font-mono text-[11px] text-[var(--md-on-surface)]"
                  />
                </label>
              )}
              <div className="hidden xl:inline-flex items-center gap-1 pl-2 border-l border-[var(--md-outline-variant)]">
                <button
                  type="button"
                  onClick={() => onFlipCanvas("horizontal")}
                  title="Flip Canvas Horizontal"
                  className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onFlipCanvas("vertical")}
                  title="Flip Canvas Vertical"
                  className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onOpenCanvasSize}
                  title="Canvas Size"
                  className="px-2 py-0.5 rounded-full font-mono text-[11px] tabular-nums text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
                >
                  {project.stats?.targetWidth || project.stats?.targetSize || 512}&times;
                  {project.stats?.targetHeight || project.stats?.targetSize || 512}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: M3 Segmented Workspace Switcher + Zoom Pill */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-full p-0.5">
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
                  className={`px-3 py-1 text-[11px] font-medium rounded-full transition-colors whitespace-nowrap ${
                    disabled
                      ? "text-[var(--md-outline)] cursor-not-allowed opacity-50"
                      : active
                      ? "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]"
                      : "text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] cursor-pointer"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {viewMode !== "atlas" && (
            <div className="inline-flex items-center bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-full px-1.5 py-0.5 gap-0.5">
              <button
                type="button"
                onClick={onZoomOut}
                title="Zoom Out"
                className="w-6 h-6 inline-flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px] tabular-nums text-[var(--md-on-surface)] w-10 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={onZoomIn}
                title="Zoom In"
                className="w-6 h-6 inline-flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onResetView}
                title="Reset Zoom"
                className="w-6 h-6 inline-flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile & Tablet M3 Action Bottom Sheet */}
      {mobileOverflowOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center"
          onClick={() => setMobileOverflowOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-[28px] bg-[var(--md-surface-container)] border-t border-[var(--md-outline-variant)] p-5 pb-7 space-y-4 max-h-[82vh] overflow-y-auto"
          >
            <div className="w-10 h-1.5 rounded-full bg-[var(--md-outline)]/40 mx-auto" />

            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-semibold text-[var(--md-on-surface)]">
                Aether2D Studio Menu
              </span>
              {authReady && (
                user ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      setMobileOverflowOpen(false);
                    }}
                    className="min-h-[40px] px-3 rounded-full bg-[var(--md-surface-high)] text-xs font-medium text-[var(--md-on-surface)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onSignIn();
                      setMobileOverflowOpen(false);
                    }}
                    className="min-h-[40px] px-3.5 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Google Sync</span>
                  </button>
                )
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <MobileSheetBtn
                Icon={Save}
                label={isSaving ? "Saving..." : "Save Project"}
                onClick={() => {
                  onSaveProject();
                  setMobileOverflowOpen(false);
                }}
              />
              <MobileSheetBtn
                Icon={FolderOpen}
                label="Project Hub"
                onClick={() => {
                  onOpenLibrary();
                  setMobileOverflowOpen(false);
                }}
              />
              <MobileSheetBtn
                Icon={FilePlus}
                label="New Document"
                onClick={() => {
                  onNewProjectDialog();
                  setMobileOverflowOpen(false);
                }}
              />
              <MobileSheetBtn
                Icon={Upload}
                label="Import SVG / Img"
                onClick={() => {
                  onTriggerImportFile();
                  setMobileOverflowOpen(false);
                }}
              />
              <MobileSheetBtn
                Icon={BookmarkPlus}
                label="Save Checkpoint"
                onClick={() => {
                  onCreateCheckpoint();
                  setMobileOverflowOpen(false);
                }}
              />
              <MobileSheetBtn
                Icon={Sparkles}
                label="Welcome Tour"
                onClick={() => {
                  onOpenWelcome();
                  setMobileOverflowOpen(false);
                }}
              />
              <MobileSheetBtn
                Icon={HelpCircle}
                label="About & Legal"
                onClick={() => {
                  onOpenAbout();
                  setMobileOverflowOpen(false);
                }}
              />
              <MobileSheetBtn
                Icon={theme === "dark" ? Sun : Moon}
                label={theme === "dark" ? "Light Theme" : "Dark Theme"}
                onClick={() => {
                  onToggleTheme();
                  setMobileOverflowOpen(false);
                }}
              />
            </div>

            <div className="pt-2 border-t border-[var(--md-outline-variant)] space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[var(--md-on-surface-variant)]">
                <span>Desktop-Only Precision Tools</span>
                <span className="inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Mobile not supported yet
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOverflowOpen(false);
                    onTriggerDesktopOnly("Freehand Pen & Path Editing");
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--md-surface-low)] border border-[var(--md-outline-variant)] text-xs text-[var(--md-on-surface-variant)] flex items-center justify-between cursor-pointer"
                >
                  <span>Pen &amp; Path Editor</span>
                  <Lock className="w-3.5 h-3.5 opacity-70" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOverflowOpen(false);
                    onTriggerDesktopOnly("2D Keyboard Sandbox (WASD)");
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--md-surface-low)] border border-[var(--md-outline-variant)] text-xs text-[var(--md-on-surface-variant)] flex items-center justify-between cursor-pointer"
                >
                  <span>2D Sandbox</span>
                  <Lock className="w-3.5 h-3.5 opacity-70" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MobileSheetBtn({
  Icon,
  label,
  onClick,
}: {
  Icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-[44px] px-3.5 rounded-2xl bg-[var(--md-surface-low)] border border-[var(--md-outline-variant)] text-xs font-medium text-[var(--md-on-surface)] flex items-center gap-2.5 hover:bg-[var(--md-surface-high)] cursor-pointer"
    >
      <Icon className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
      <span className="truncate">{label}</span>
    </button>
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
      className={`px-2.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
        active
          ? "bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]"
          : "text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)]"
      }`}
    >
      {label}
    </button>
  );
}

function MenuDropdown({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute left-0 top-full mt-1.5 w-64 rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] shadow-xl py-1.5 z-50">
      {children}
    </div>
  );
}

function MenuDivider() {
  return <div className="my-1 border-t border-[var(--md-outline-variant)]" />;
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
      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-4 transition-colors ${
        disabled
          ? "text-[var(--md-outline)] opacity-50 cursor-not-allowed"
          : "text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] cursor-pointer"
      }`}
    >
      <span className="truncate">{label}</span>
      {shortcut && (
        <span className="font-mono text-[10px] text-[var(--md-on-surface-variant)] shrink-0">
          {shortcut}
        </span>
      )}
    </button>
  );
}
