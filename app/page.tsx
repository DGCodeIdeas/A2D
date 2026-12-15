"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  Sparkles,
  Sliders,
  Layers,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { StudioErrorBoundary } from "@/components/error-boundary";
import { StudioHeader, type ExtendedCanvasViewMode } from "@/components/studio-header";
import { GeneratorSidebar } from "@/components/generator-sidebar";
import { ViewportCanvas, type CanvasViewMode } from "@/components/viewport-canvas";
import { InspectorPanel } from "@/components/inspector-panel";
import { SpriteAtlasStudio } from "@/components/sprite-atlas-studio";
import { LibraryDrawer } from "@/components/library-drawer";
import { WebGameModal } from "@/components/web-game-modal";
import {
  CanvasSizeDialog,
  ColorAdjustDialog,
  NewProjectDialog,
} from "@/components/studio-dialogs";
import { auth, testFirestoreConnection } from "@/lib/firebase";
import { BASE_MODEL_CATALOG } from "@/lib/models";
import { STARTER_TEMPLATES } from "@/lib/preset-assets";
import {
  addEmptyLayer,
  adjustSvgColors,
  centerArtworkInViewBox,
  createBlankInkscapeSvg,
  deleteElementsByIds,
  duplicateLayer,
  extractElementsMarkup,
  findAllElementIds,
  findElementsBySimilarFill,
  flattenVisibleLayers,
  flipSvgCanvas,
  getElementInspectInfo,
  importRawSvgToInkscape,
  inspectSvgClient,
  mergeLayerDown,
  moveElementZOrder,
  parseViewBox,
  pasteElementsMarkup,
  resizeCanvasViewBox,
  rotateSvgCanvas,
  setElementStyle,
  trimCanvasToBounds,
} from "@/lib/svg-dom-editor";
import {
  downloadInkscapeSvg,
  downloadPlainSvg,
  downloadPngFromSvg,
} from "@/lib/export-utils";
import {
  clearAutoSaveDraft,
  deleteCloudFolder,
  deleteCloudProject,
  deleteCloudVersion,
  deleteLocalFolder,
  deleteLocalProject,
  deleteLocalVersion,
  exportProjectsBundleFile,
  fetchCloudFolders,
  fetchCloudProjects,
  fetchCloudVersions,
  loadAutoSaveDraft,
  loadLocalFolders,
  loadLocalProjects,
  loadLocalVersions,
  parseAndSanitizeBundleJson,
  saveAutoSaveDraft,
  saveCloudFolder,
  saveCloudProject,
  saveCloudVersion,
  saveLocalFolder,
  saveLocalProject,
  saveLocalVersion,
  signInWithGooglePopup,
  signOutStudio,
} from "@/lib/project-store";
import {
  DEFAULT_TOOL_OPTIONS,
  DEFAULT_TRACE_SETTINGS,
  type AIProviderOption,
  type AtlasRecipe,
  type CanvasTool,
  type FocusMode,
  type ProjectFolder,
  type ProjectStatus,
  type ProjectVersion,
  type StudioProject,
  type ToolDrawOptions,
  type TraceSettings,
} from "@/lib/vector-types";

const INITIAL_PROVIDERS: AIProviderOption[] = BASE_MODEL_CATALOG.map((m) => ({
  ...m,
  available: m.category === "gemini-free" || m.category === "community-free",
}));

const MAX_UNDO_STEPS = 40;

function computeProjectSignature(p: StudioProject): string {
  return JSON.stringify({
    title: p.title,
    prompt: p.prompt,
    negativePrompt: p.negativePrompt || "",
    notes: p.notes || "",
    folderId: p.folderId || null,
    status: p.status || "draft",
    tags: p.tags || [],
    starred: Boolean(p.starred),
    svg: p.svg,
    atlasRecipe: p.atlasRecipe || null,
  });
}

function GraphiteStudioWorkspace() {
  const [project, setProject] = useState<StudioProject>(STARTER_TEMPLATES[0]);
  const [savedSnapshot, setSavedSnapshot] = useState<StudioProject>(STARTER_TEMPLATES[0]);
  const [savedSignature, setSavedSignature] = useState<string>(() =>
    computeProjectSignature(STARTER_TEMPLATES[0])
  );
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [recoveredDraft, setRecoveredDraft] = useState<StudioProject | null>(null);

  const [providers, setProviders] = useState<AIProviderOption[]>(INITIAL_PROVIDERS);
  const [selectedModelId, setSelectedModelId] = useState<string>("gemini-4-hydrogen");
  const [focusMode, setFocusMode] = useState<FocusMode>("vector");
  const [prompt, setPrompt] = useState<string>("");
  const [negativePrompt, setNegativePrompt] = useState<string>("");
  const [aspectRatio, setAspectRatio] = useState<string>("1:1");
  const [transparentBg, setTransparentBg] = useState<boolean>(true);
  const [nativeSvgLayering, setNativeSvgLayering] = useState<boolean>(true);
  const [styleBias, setStyleBias] = useState<string>("none");
  const [traceSettings, setTraceSettings] = useState<TraceSettings>(DEFAULT_TRACE_SETTINGS);

  const [viewMode, setViewMode] = useState<ExtendedCanvasViewMode>("vector");
  const [atlasSyncNonce, setAtlasSyncNonce] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showRulers, setShowRulers] = useState<boolean>(true);
  const [snapToGrid, setSnapToGrid] = useState<boolean>(true);

  const [activeTool, setActiveTool] = useState<CanvasTool>("select");
  const [toolOptions, setToolOptions] = useState<ToolDrawOptions>(DEFAULT_TOOL_OPTIONS);
  const [selectedElementIds, setSelectedElementIds] = useState<string[]>([]);
  const [activeLayerId, setActiveLayerId] = useState<string | null>(
    STARTER_TEMPLATES[0].layers[STARTER_TEMPLATES[0].layers.length - 1]?.id || null
  );
  const [svgClipboard, setSvgClipboard] = useState<string[]>([]);

  // Undo / Redo Stacks
  const [historyPast, setHistoryPast] = useState<string[]>([]);
  const [historyFuture, setHistoryFuture] = useState<string[]>([]);
  const [lastCommittedSvg, setLastCommittedSvg] = useState<string>(STARTER_TEMPLATES[0].svg);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [mobileTab, setMobileTab] = useState<"generator" | "canvas" | "inspector">("canvas");

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isReTracing, setIsReTracing] = useState<boolean>(false);
  const [isEnhancing, setIsEnhancing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [processingLabel, setProcessingLabel] = useState<string>("");

  const [libraryOpen, setLibraryOpen] = useState<boolean>(false);
  const [sandboxOpen, setSandboxOpen] = useState<boolean>(false);
  const [newDocOpen, setNewDocOpen] = useState<boolean>(false);
  const [canvasSizeOpen, setCanvasSizeOpen] = useState<boolean>(false);
  const [colorAdjustOpen, setColorAdjustOpen] = useState<boolean>(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudProjects, setCloudProjects] = useState<StudioProject[]>([]);
  const [localProjects, setLocalProjects] = useState<StudioProject[]>([]);
  const [folders, setFolders] = useState<ProjectFolder[]>([]);
  const [versions, setVersions] = useState<ProjectVersion[]>([]);
  const [loadingCloud, setLoadingCloud] = useState<boolean>(false);
  const [loadingVersions, setLoadingVersions] = useState<boolean>(false);

  const svgContainerRef = useRef<HTMLDivElement | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const isDirty = useMemo(
    () => computeProjectSignature(project) !== savedSignature,
    [project, savedSignature]
  );

  const selectedElementInfo = useMemo(() => {
    if (!selectedElementIds.length) return null;
    return getElementInspectInfo(project.svg, selectedElementIds[0]);
  }, [project.svg, selectedElementIds]);

  const currentViewBox = useMemo(() => parseViewBox(project.svg), [project.svg]);

  const activeFolderName = useMemo(
    () => folders.find((f) => f.id === project.folderId)?.name,
    [folders, project.folderId]
  );

  const recentProjects = useMemo(() => {
    const merged = new Map<string, StudioProject>();
    for (const p of localProjects) merged.set(p.id, p);
    for (const p of cloudProjects) merged.set(p.id, p);
    return Array.from(merged.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [localProjects, cloudProjects]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Bootstrap local storage, responsive rails, providers, draft recovery, and Firebase auth
  useEffect(() => {
    testFirestoreConnection();

    const raf = requestAnimationFrame(() => {
      if (window.innerWidth < 1280) {
        setInspectorOpen(false);
      }
      setLocalProjects(loadLocalProjects());
      setFolders(loadLocalFolders());
      const draft = loadAutoSaveDraft();
      if (draft && draft.updatedAt > STARTER_TEMPLATES[0].updatedAt + 2000) {
        setRecoveredDraft(draft);
      }
    });

    fetch("/api/providers")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.providers && Array.isArray(data.providers)) {
          setProviders(data.providers);
        }
      })
      .catch(() => {});

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setCloudProjects([]);
      }
      setAuthReady(true);
    });
    return () => {
      cancelAnimationFrame(raf);
      unsub();
    };
  }, []);

  // Load cloud library + folders once authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;

    const loadCloud = async () => {
      setLoadingCloud(true);
      try {
        const [items, cloudFolders] = await Promise.all([
          fetchCloudProjects(user.uid),
          fetchCloudFolders(user.uid),
        ]);
        if (!cancelled) {
          setCloudProjects(
            items.map((item) => {
              const inspected = inspectSvgClient(item.svg);
              return {
                ...item,
                layers: inspected.layers,
                palette: inspected.palette.length ? inspected.palette : item.palette,
                stats: inspected.stats,
              };
            })
          );
          setFolders((prevLocal) => {
            const byId = new Map<string, ProjectFolder>();
            for (const f of prevLocal) byId.set(f.id, f);
            for (const cf of cloudFolders) byId.set(cf.id, cf);
            return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
          });
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "Could not load cloud library.");
        }
      } finally {
        if (!cancelled) setLoadingCloud(false);
      }
    };

    void loadCloud();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Load version checkpoints for the active project
  useEffect(() => {
    let cancelled = false;
    const loadHistory = async () => {
      const localVers = loadLocalVersions(project.id);
      setVersions(localVers);

      if (!user || project.storageSource !== "cloud") {
        setLoadingVersions(false);
        return;
      }

      setLoadingVersions(true);
      try {
        const cloudVers = await fetchCloudVersions(user.uid, project.id);
        if (!cancelled) {
          const map = new Map<string, ProjectVersion>();
          for (const lv of localVers) map.set(lv.id, lv);
          for (const cv of cloudVers) map.set(cv.id, cv);
          setVersions(Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt));
        }
      } catch {
        // retain local checkpoints seamlessly
      } finally {
        if (!cancelled) setLoadingVersions(false);
      }
    };

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [project.id, project.storageSource, user]);

  // Debounced auto-save draft recovery
  useEffect(() => {
    if (!isDirty) return;
    const timer = setTimeout(() => {
      saveAutoSaveDraft(project);
    }, 1500);
    return () => clearTimeout(timer);
  }, [project, isDirty]);

  // Commit SVG DOM mutation with Undo/Redo support
  const commitSvgChange = useCallback(
    (nextSvg: string, recordUndo: boolean = true) => {
      const inspected = inspectSvgClient(nextSvg);

      if (recordUndo && nextSvg !== lastCommittedSvg) {
        setHistoryPast((past) => [...past.slice(-(MAX_UNDO_STEPS - 1)), lastCommittedSvg]);
        setHistoryFuture([]);
        setLastCommittedSvg(nextSvg);
      }

      setProject((prev) => ({
        ...prev,
        svg: nextSvg,
        layers: inspected.layers,
        palette: inspected.palette.length ? inspected.palette : prev.palette,
        stats: inspected.stats,
        updatedAt: Date.now(),
      }));
    },
    [lastCommittedSvg]
  );

  const handleUndo = useCallback(() => {
    if (!historyPast.length) return;
    const previousSvg = historyPast[historyPast.length - 1];
    const remainingPast = historyPast.slice(0, -1);
    setHistoryPast(remainingPast);
    setHistoryFuture((f) => [project.svg, ...f.slice(0, MAX_UNDO_STEPS - 1)]);
    setLastCommittedSvg(previousSvg);

    const inspected = inspectSvgClient(previousSvg);
    setProject((prev) => ({
      ...prev,
      svg: previousSvg,
      layers: inspected.layers,
      palette: inspected.palette.length ? inspected.palette : prev.palette,
      stats: inspected.stats,
      updatedAt: Date.now(),
    }));
    setSelectedElementIds([]);
  }, [historyPast, project.svg]);

  const handleRedo = useCallback(() => {
    if (!historyFuture.length) return;
    const nextSvg = historyFuture[0];
    const remainingFuture = historyFuture.slice(1);
    setHistoryFuture(remainingFuture);
    setHistoryPast((p) => [...p.slice(-(MAX_UNDO_STEPS - 1)), project.svg]);
    setLastCommittedSvg(nextSvg);

    const inspected = inspectSvgClient(nextSvg);
    setProject((prev) => ({
      ...prev,
      svg: nextSvg,
      layers: inspected.layers,
      palette: inspected.palette.length ? inspected.palette : prev.palette,
      stats: inspected.stats,
      updatedAt: Date.now(),
    }));
    setSelectedElementIds([]);
  }, [historyFuture, project.svg]);

  const loadProjectIntoWorkspace = useCallback(
    (target: StudioProject, markSaved: boolean = true) => {
      const inspected = inspectSvgClient(target.svg);
      const hydrated: StudioProject = {
        ...target,
        layers: inspected.layers.length ? inspected.layers : target.layers,
        palette: inspected.palette.length ? inspected.palette : target.palette,
        stats: inspected.stats.pathCount ? inspected.stats : target.stats,
      };
      setProject(hydrated);
      if (markSaved) {
        setSavedSnapshot(hydrated);
        setSavedSignature(computeProjectSignature(hydrated));
        setLastSavedAt(hydrated.updatedAt || Date.now());
      }
      setLastCommittedSvg(hydrated.svg);
      setHistoryPast([]);
      setHistoryFuture([]);
      setSelectedElementIds([]);
      setActiveLayerId(hydrated.layers[hydrated.layers.length - 1]?.id || null);

      if (hydrated.prompt !== undefined) setPrompt(hydrated.prompt);
      setNegativePrompt(hydrated.negativePrompt || "");
      if (hydrated.focusMode) setFocusMode(hydrated.focusMode);
      if (hydrated.traceSettings) setTraceSettings(hydrated.traceSettings);
      setViewMode(hydrated.assetType === "sprite-atlas" ? "atlas" : "vector");
      setAtlasSyncNonce((n) => n + 1);
      setMobileTab("canvas");
    },
    []
  );

  const applyNewGeneratedResult = useCallback(
    (next: StudioProject) => {
      setProject(next);
      setSavedSnapshot(next);
      setSavedSignature(computeProjectSignature(next));
      setLastSavedAt(Date.now());
      setLastCommittedSvg(next.svg);
      setHistoryPast([]);
      setHistoryFuture([]);
      setSelectedElementIds([]);
      setActiveLayerId(next.layers[next.layers.length - 1]?.id || null);

      const updatedLocal = saveLocalProject(next);
      setLocalProjects(updatedLocal);
      setViewMode("vector");
      setMobileTab("canvas");
    },
    []
  );

  // ---------- Generation & Vectorize Actions ----------

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setIsGenerating(true);
    setErrorMsg(null);
    setProcessingLabel("1/3 Synthesizing artwork...");

    const t1 = setTimeout(() => setProcessingLabel("2/3 Clustering layers & tracing SVG..."), 2400);
    const t2 = setTimeout(() => setProcessingLabel("3/3 Optimizing Inkscape XML via SVGO..."), 5500);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          negativePrompt: negativePrompt.trim() || undefined,
          focusMode,
          modelId: selectedModelId,
          aspectRatio,
          transparentBg,
          nativeSvgLayering,
          styleBias,
          targetSize: 512,
          traceSettings: {
            ...traceSettings,
            removeBackground: transparentBg ? traceSettings.removeBackground : false,
          },
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Generation failed (${res.status})`);
      }

      const now = Date.now();
      const created: StudioProject = {
        id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
        title: data.title || "Untitled Vector",
        prompt: prompt.trim(),
        negativePrompt: negativePrompt.trim() || undefined,
        assetType: focusMode === "game-asset" ? "game-asset" : "vector",
        status: "draft",
        tags: [],
        folderId: project.folderId || null,
        focusMode,
        modelId: data.modelId || selectedModelId,
        modelName: data.modelName,
        aspectRatio,
        pipeline: data.pipeline || "AI Inkscape SVG",
        svg: data.svg,
        plainSvg: data.plainSvg,
        sourceImageUrl: data.sourceImageUrl,
        palette: data.palette || [],
        layers: data.layers || [],
        stats: data.stats,
        traceSettings: data.traceSettings || traceSettings,
        createdAt: now,
        updatedAt: now,
        storageSource: "local",
      };

      applyNewGeneratedResult(created);
      showToast(`Generated ${created.layers.length} Inkscape layers`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Vector generation failed.");
    } finally {
      clearTimeout(t1);
      clearTimeout(t2);
      setIsGenerating(false);
      setProcessingLabel("");
    }
  };

  const handleUploadAndTrace = async (imageBase64: string, imageMimeType: string) => {
    setIsGenerating(true);
    setErrorMsg(null);
    setProcessingLabel("Isolating backdrop & clustering Inkscape layers...");

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          focusMode,
          modelId: "upload-trace",
          aspectRatio,
          transparentBg,
          imageBase64,
          imageMimeType,
          targetSize: 512,
          traceSettings,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Vectorize failed (${res.status})`);
      }

      const now = Date.now();
      const created: StudioProject = {
        id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
        title: data.title || "Traced Vector",
        prompt: prompt.trim() || "Direct raster upload vectorization",
        assetType: focusMode === "game-asset" ? "game-asset" : "vector",
        status: "draft",
        tags: [],
        folderId: project.folderId || null,
        focusMode,
        modelId: "upload-trace",
        modelName: data.modelName,
        aspectRatio,
        pipeline: data.pipeline,
        svg: data.svg,
        plainSvg: data.plainSvg,
        sourceImageUrl: data.sourceImageUrl,
        palette: data.palette || [],
        layers: data.layers || [],
        stats: data.stats,
        traceSettings: data.traceSettings || traceSettings,
        createdAt: now,
        updatedAt: now,
        storageSource: "local",
      };

      applyNewGeneratedResult(created);
      showToast(`Traced ${created.layers.length} Inkscape layers`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload trace failed.");
    } finally {
      setIsGenerating(false);
      setProcessingLabel("");
    }
  };

  const handleImportSvgText = (rawSvgText: string, filename: string) => {
    try {
      const inkscapeSvg = importRawSvgToInkscape(rawSvgText);
      const inspected = inspectSvgClient(inkscapeSvg);
      const now = Date.now();
      const cleanName = filename.replace(/\.svg$/i, "").trim() || "Imported SVG";
      const created: StudioProject = {
        id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
        title: cleanName,
        prompt: `Imported vector file (${filename})`,
        assetType: focusMode === "game-asset" ? "game-asset" : "vector",
        status: "draft",
        tags: [],
        folderId: project.folderId || null,
        focusMode,
        modelId: "svg-import",
        aspectRatio: "1:1",
        pipeline: "Direct SVG Import",
        svg: inkscapeSvg,
        palette: inspected.palette,
        layers: inspected.layers,
        stats: inspected.stats,
        traceSettings,
        createdAt: now,
        updatedAt: now,
        storageSource: "local",
      };
      applyNewGeneratedResult(created);
      showToast(`Opened ${filename} (${inspected.layers.length} layers)`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid SVG file.");
    }
  };

  const handleVectorizeCellToCanvas = async (imageUrl: string, poseLabel: string) => {
    setIsReTracing(true);
    setProcessingLabel(`Tracing "${poseLabel}" frame into editable Inkscape SVG...`);
    try {
      const res = await fetch("/api/vectorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: imageUrl,
          title: `${project.title} - ${poseLabel}`,
          targetSize: 512,
          traceSettings,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Cell vectorization failed.");
      const updated: StudioProject = {
        ...project,
        svg: data.svg,
        plainSvg: data.plainSvg,
        sourceImageUrl: imageUrl,
        palette: data.palette || project.palette,
        layers: data.layers || project.layers,
        stats: data.stats || project.stats,
        updatedAt: Date.now(),
      };
      setProject(updated);
      setHistoryPast((p) => [...p.slice(-(MAX_UNDO_STEPS - 1)), lastCommittedSvg]);
      setLastCommittedSvg(data.svg);
      setViewMode("vector");
      showToast(`Traced "${poseLabel}" into Inkscape vector layers`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not trace sprite frame.");
    } finally {
      setIsReTracing(false);
      setProcessingLabel("");
    }
  };

  const handleReTrace = async () => {
    if (!project.sourceImageUrl) return;
    setIsReTracing(true);
    setErrorMsg(null);
    setProcessingLabel("Re-tracing cached raster with updated settings...");

    try {
      const res = await fetch("/api/vectorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: project.sourceImageUrl,
          title: project.title,
          targetSize: project.stats?.targetSize || 512,
          traceSettings,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Re-trace failed (${res.status})`);
      }

      commitSvgChange(data.svg, true);
      setProject((prev) => ({
        ...prev,
        plainSvg: data.plainSvg,
        traceSettings,
      }));
      showToast(`Re-traced (${data.stats?.pathCount || 0} paths)`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Re-trace failed.");
    } finally {
      setIsReTracing(false);
      setProcessingLabel("");
    }
  };

  const handleEnhancePrompt = async () => {
    if (!prompt.trim()) return;
    setIsEnhancing(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/gemini/enhance-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.trim(), focusMode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Prompt refinement failed.");
      if (data.enhancedPrompt) {
        setPrompt(data.enhancedPrompt);
        showToast("Prompt refined for crisp vector separation");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Prompt refinement failed.");
    } finally {
      setIsEnhancing(false);
    }
  };

  // ---------- Save, Copy, Folders & Version Checkpoints ----------

  const handleSaveProject = useCallback(async () => {
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const toSave: StudioProject = {
        ...project,
        prompt: prompt || project.prompt,
        negativePrompt: negativePrompt || project.negativePrompt,
        updatedAt: Date.now(),
      };

      const updatedLocal = saveLocalProject(toSave);
      setLocalProjects(updatedLocal);
      clearAutoSaveDraft();

      if (!user) {
        setProject(toSave);
        setSavedSnapshot(toSave);
        setSavedSignature(computeProjectSignature(toSave));
        setLastSavedAt(Date.now());
        showToast("Saved to browser library (sign in to sync to cloud)");
        return;
      }

      const isExistingCloud = cloudProjects.some((p) => p.id === toSave.id);
      const { savedProject, warning } = await saveCloudProject(
        user.uid,
        toSave,
        isExistingCloud
      );
      setProject(savedProject);
      setSavedSnapshot(savedProject);
      setSavedSignature(computeProjectSignature(savedProject));
      setLastSavedAt(Date.now());
      setCloudProjects((prev) => {
        const filtered = prev.filter((p) => p.id !== savedProject.id);
        return [savedProject, ...filtered];
      });
      if (warning) {
        setErrorMsg(warning);
      } else {
        showToast("Saved to Cloud Library");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setIsSaving(false);
    }
  }, [project, prompt, negativePrompt, user, cloudProjects, showToast]);

  const handleSaveAsCopy = useCallback(async () => {
    const now = Date.now();
    const copy: StudioProject = {
      ...project,
      id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
      title: `${project.title} Copy`,
      createdAt: now,
      updatedAt: now,
      storageSource: "local",
    };
    const updatedLocal = saveLocalProject(copy);
    setLocalProjects(updatedLocal);
    loadProjectIntoWorkspace(copy, true);

    if (user) {
      try {
        const { savedProject } = await saveCloudProject(user.uid, copy, false);
        setProject(savedProject);
        setSavedSnapshot(savedProject);
        setSavedSignature(computeProjectSignature(savedProject));
        setCloudProjects((prev) => [savedProject, ...prev]);
        showToast("Saved copy to Cloud & Local");
        return;
      } catch {
        // keep local copy
      }
    }
    showToast("Saved duplicate copy locally");
  }, [project, user, loadProjectIntoWorkspace, showToast]);

  const handleCreateCheckpoint = useCallback(
    async (label?: string, note?: string) => {
      const checkpointTitle =
        (label && label.trim()) || `v${versions.length + 1} Checkpoint`;
      const ver: ProjectVersion = {
        id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        projectId: project.id,
        label: checkpointTitle,
        note,
        svg: project.svg,
        prompt: prompt || project.prompt,
        negativePrompt: negativePrompt || project.negativePrompt,
        pathCount: project.stats?.pathCount || 0,
        layerCount: project.layers.length || 1,
        createdAt: Date.now(),
      };

      const nextLocal = saveLocalVersion(ver);
      setVersions(nextLocal);
      setProject((p) => ({ ...p, versionCount: nextLocal.length }));

      if (user && project.storageSource === "cloud") {
        try {
          const savedCloud = await saveCloudVersion(user.uid, project.id, ver);
          setVersions((prev) => [savedCloud, ...prev.filter((x) => x.id !== savedCloud.id)]);
          showToast(`Saved cloud checkpoint "${checkpointTitle}"`);
          return;
        } catch {
          // fallback to local
        }
      }
      showToast(`Saved checkpoint "${checkpointTitle}"`);
    },
    [versions.length, project, prompt, negativePrompt, user, showToast]
  );

  const handleRestoreVersion = (v: ProjectVersion) => {
    commitSvgChange(v.svg, true);
    if (v.prompt) setPrompt(v.prompt);
    if (v.negativePrompt !== undefined) setNegativePrompt(v.negativePrompt);
    showToast(`Restored checkpoint "${v.label}"`);
  };

  const handleBranchVersion = async (v: ProjectVersion) => {
    const now = Date.now();
    const inspected = inspectSvgClient(v.svg);
    const branched: StudioProject = {
      ...project,
      id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
      title: `${project.title} (${v.label})`,
      svg: v.svg,
      prompt: v.prompt || project.prompt,
      negativePrompt: v.negativePrompt ?? project.negativePrompt,
      layers: inspected.layers,
      palette: inspected.palette,
      stats: inspected.stats,
      createdAt: now,
      updatedAt: now,
      storageSource: "local",
    };
    const updatedLocal = saveLocalProject(branched);
    setLocalProjects(updatedLocal);
    loadProjectIntoWorkspace(branched, true);
    showToast(`Branched "${v.label}" into new project`);
  };

  const handleDeleteVersion = async (v: ProjectVersion) => {
    setVersions(deleteLocalVersion(v.projectId, v.id));
    if (user && project.storageSource === "cloud") {
      try {
        await deleteCloudVersion(v.projectId, v.id);
      } catch {
        // ignore
      }
    }
    showToast("Deleted checkpoint");
  };

  const handleRevertToSaved = () => {
    loadProjectIntoWorkspace(savedSnapshot, true);
    clearAutoSaveDraft();
    showToast("Reverted canvas to last saved state");
  };

  // ---------- Folders, Bulk Management & Bundles ----------

  const handleCreateFolder = async (name: string) => {
    const newFolder: ProjectFolder = {
      id: `fld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      color: "#A1A1AA",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setFolders(saveLocalFolder(newFolder));
    if (user) {
      try {
        const savedCloud = await saveCloudFolder(user.uid, newFolder, false);
        setFolders((prev) => [savedCloud, ...prev.filter((f) => f.id !== savedCloud.id)]);
      } catch {
        // keep local folder
      }
    }
    showToast(`Created pack "${name}"`);
  };

  const handleDeleteFolder = async (folderId: string) => {
    setFolders(deleteLocalFolder(folderId));
    if (user) {
      try {
        await deleteCloudFolder(folderId);
      } catch {
        // ignore
      }
    }
    showToast("Deleted folder pack");
  };

  const handleDeleteProjects = async (targets: StudioProject[]) => {
    for (const target of targets) {
      if (target.storageSource === "cloud" && user) {
        try {
          await deleteCloudProject(target.id);
          setCloudProjects((prev) => prev.filter((p) => p.id !== target.id));
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : "Failed to delete cloud project.");
        }
      } else {
        setLocalProjects(deleteLocalProject(target.id));
      }
    }
    showToast(`Deleted ${targets.length} project${targets.length > 1 ? "s" : ""}`);
  };

  const handleDuplicateProjectItem = async (item: StudioProject) => {
    const now = Date.now();
    const dup: StudioProject = {
      ...item,
      id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
      title: `${item.title} Copy`,
      createdAt: now,
      updatedAt: now,
      storageSource: "local",
    };
    setLocalProjects(saveLocalProject(dup));
    showToast(`Duplicated "${item.title}"`);
  };

  const handleSyncLocalToCloud = async (item: StudioProject) => {
    if (!user) return;
    try {
      const { savedProject, warning } = await saveCloudProject(user.uid, item, false);
      if (warning) {
        setErrorMsg(warning);
        return;
      }
      setCloudProjects((prev) => [savedProject, ...prev.filter((p) => p.id !== savedProject.id)]);
      setLocalProjects(deleteLocalProject(item.id));
      showToast(`Synced "${item.title}" to Cloud`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Sync failed.");
    }
  };

  const handleBulkMoveToFolder = async (targets: StudioProject[], folderId: string | null) => {
    for (const t of targets) {
      const updated = { ...t, folderId, updatedAt: Date.now() };
      if (t.storageSource === "cloud" && user) {
        await saveCloudProject(user.uid, updated, true).catch(() => {});
        setCloudProjects((prev) => prev.map((p) => (p.id === t.id ? updated : p)));
      } else {
        setLocalProjects(saveLocalProject(updated));
      }
      if (project.id === t.id) {
        setProject((p) => ({ ...p, folderId }));
      }
    }
    showToast(`Moved ${targets.length} project${targets.length > 1 ? "s" : ""}`);
  };

  const handleBulkChangeStatus = async (targets: StudioProject[], status: ProjectStatus) => {
    for (const t of targets) {
      const updated = { ...t, status, updatedAt: Date.now() };
      if (t.storageSource === "cloud" && user) {
        await saveCloudProject(user.uid, updated, true).catch(() => {});
        setCloudProjects((prev) => prev.map((p) => (p.id === t.id ? updated : p)));
      } else {
        setLocalProjects(saveLocalProject(updated));
      }
      if (project.id === t.id) {
        setProject((p) => ({ ...p, status }));
      }
    }
    showToast(`Updated status to "${status}"`);
  };

  const handleToggleStar = async (item: StudioProject) => {
    const updated = { ...item, starred: !item.starred, updatedAt: Date.now() };
    if (item.storageSource === "cloud" && user) {
      await saveCloudProject(user.uid, updated, true).catch(() => {});
      setCloudProjects((prev) => prev.map((p) => (p.id === item.id ? updated : p)));
    } else {
      setLocalProjects(saveLocalProject(updated));
    }
    if (project.id === item.id) {
      setProject((p) => ({ ...p, starred: updated.starred }));
    }
  };

  const handleImportBundleText = (rawJson: string) => {
    try {
      const { folders: importedFolders, projects: importedProjects, versionsByProject } =
        parseAndSanitizeBundleJson(rawJson);

      for (const f of importedFolders) {
        setFolders(saveLocalFolder(f));
      }
      for (const p of importedProjects) {
        setLocalProjects(saveLocalProject(p));
        const vers = versionsByProject[p.id] || [];
        for (const v of vers) {
          saveLocalVersion(v);
        }
      }
      if (importedProjects.length > 0) {
        loadProjectIntoWorkspace(importedProjects[0], true);
      }
      showToast(`Imported ${importedProjects.length} project(s) from bundle`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to import .aetherproj.json bundle.");
    }
  };

  // ---------- Photoshop / Inkscape Selection, Clipboard & Image Ops ----------

  const handleCopySelection = useCallback(() => {
    if (!selectedElementIds.length) return;
    const markups = extractElementsMarkup(project.svg, selectedElementIds);
    if (markups.length) {
      setSvgClipboard(markups);
      showToast(`Copied ${markups.length} shape(s)`);
    }
  }, [selectedElementIds, project.svg, showToast]);

  const handleCutSelection = useCallback(() => {
    if (!selectedElementIds.length) return;
    const markups = extractElementsMarkup(project.svg, selectedElementIds);
    if (markups.length) {
      setSvgClipboard(markups);
      commitSvgChange(deleteElementsByIds(project.svg, selectedElementIds), true);
      setSelectedElementIds([]);
      showToast(`Cut ${markups.length} shape(s)`);
    }
  }, [selectedElementIds, project.svg, commitSvgChange, showToast]);

  const handlePasteSelection = useCallback(() => {
    if (!svgClipboard.length) return;
    const { nextSvg, pastedIds } = pasteElementsMarkup(
      project.svg,
      svgClipboard,
      activeLayerId,
      18
    );
    commitSvgChange(nextSvg, true);
    if (pastedIds.length) setSelectedElementIds(pastedIds);
  }, [svgClipboard, project.svg, activeLayerId, commitSvgChange]);

  const handleDuplicateSelection = useCallback(() => {
    if (!selectedElementIds.length) return;
    const markups = extractElementsMarkup(project.svg, selectedElementIds);
    const { nextSvg, pastedIds } = pasteElementsMarkup(
      project.svg,
      markups,
      activeLayerId,
      20
    );
    commitSvgChange(nextSvg, true);
    if (pastedIds.length) setSelectedElementIds(pastedIds);
  }, [selectedElementIds, project.svg, activeLayerId, commitSvgChange]);

  const handleDeleteSelection = useCallback(() => {
    if (!selectedElementIds.length) return;
    commitSvgChange(deleteElementsByIds(project.svg, selectedElementIds), true);
    setSelectedElementIds([]);
  }, [selectedElementIds, project.svg, commitSvgChange]);

  const handleSelectAll = useCallback(() => {
    const allIds = findAllElementIds(project.svg);
    setSelectedElementIds(allIds);
    if (allIds.length) showToast(`Selected ${allIds.length} shapes`);
  }, [project.svg, showToast]);

  const handleSelectSimilarColor = useCallback(() => {
    if (!selectedElementInfo || selectedElementInfo.fill === "none") return;
    const ids = findElementsBySimilarFill(project.svg, selectedElementInfo.fill);
    setSelectedElementIds(ids);
    showToast(`Selected ${ids.length} shapes with ${selectedElementInfo.fill}`);
  }, [selectedElementInfo, project.svg, showToast]);

  const getCanvasContentBBox = () => {
    const svgEl = svgContainerRef.current?.querySelector("svg");
    if (!svgEl) return null;
    try {
      const b = svgEl.getBBox();
      if (b.width > 0 && b.height > 0) {
        return { x: b.x, y: b.y, width: b.width, height: b.height };
      }
    } catch {
      // ignore empty SVG
    }
    return null;
  };

  // Global Studio Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable);

      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (e.shiftKey) void handleSaveAsCopy();
        else void handleSaveProject();
        return;
      }

      if (isInput) return;

      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === "o") {
        e.preventDefault();
        setLibraryOpen(true);
        return;
      }
      if (mod && e.key.toLowerCase() === "n") {
        e.preventDefault();
        setNewDocOpen(true);
        return;
      }
      if (mod && e.key.toLowerCase() === "c") {
        e.preventDefault();
        handleCopySelection();
        return;
      }
      if (mod && e.key.toLowerCase() === "x") {
        e.preventDefault();
        handleCutSelection();
        return;
      }
      if (mod && e.key.toLowerCase() === "v") {
        e.preventDefault();
        handlePasteSelection();
        return;
      }
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        handleDuplicateSelection();
        return;
      }
      if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault();
        handleSelectAll();
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedElementIds.length > 0) {
        e.preventDefault();
        handleDeleteSelection();
        return;
      }
      if (e.key === "Escape") {
        setSelectedElementIds([]);
        return;
      }

      // Single-letter tool hotkeys (Vector mode)
      if (!mod && !e.altKey && viewMode !== "atlas") {
        const keyMap: Record<string, CanvasTool> = {
          v: "select",
          p: "pen",
          r: "rect",
          u: "round-rect",
          o: "ellipse",
          l: "line",
          y: "polygon",
          t: "text",
          g: "bucket",
          i: "eyedropper",
          e: "eraser",
          h: "pan",
        };
        const tool = keyMap[e.key.toLowerCase()];
        if (tool) setActiveTool(tool);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleSaveProject,
    handleSaveAsCopy,
    handleCopySelection,
    handleCutSelection,
    handlePasteSelection,
    handleDuplicateSelection,
    handleSelectAll,
    handleDeleteSelection,
    selectedElementIds.length,
    viewMode,
  ]);

  const handleSignIn = async () => {
    try {
      await signInWithGooglePopup();
      showToast("Signed in with Google");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Google Sign-In failed.");
    }
  };

  const handleSignOut = async () => {
    await signOutStudio();
    showToast("Signed out");
  };

  const viewportMode: CanvasViewMode = viewMode === "atlas" ? "vector" : viewMode;

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#09090B] text-zinc-100">
      {/* Hidden Direct File Importer for File -> Import SVG or Image */}
      <input
        ref={importFileRef}
        type="file"
        accept=".svg,image/svg+xml,image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const isSvg = file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg");
          const reader = new FileReader();
          reader.onload = () => {
            const res = String(reader.result || "");
            if (!res) return;
            if (isSvg) handleImportSvgText(res, file.name);
            else void handleUploadAndTrace(res, file.type);
          };
          if (isSvg) reader.readAsText(file);
          else reader.readAsDataURL(file);
          e.target.value = "";
        }}
        className="hidden"
      />

      <StudioHeader
        project={project}
        folderName={activeFolderName}
        isDirty={isDirty}
        lastSavedAt={lastSavedAt}
        onChangeTitle={(title) => setProject((p) => ({ ...p, title }))}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        hasSourceImage={Boolean(project.sourceImageUrl)}
        zoom={zoom}
        onZoomIn={() => setZoom((z) => Math.min(4, Number((z + 0.2).toFixed(2))))}
        onZoomOut={() => setZoom((z) => Math.max(0.25, Number((z - 0.2).toFixed(2))))}
        onResetView={() => setZoom(1)}
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid((g) => !g)}
        showRulers={showRulers}
        onToggleRulers={() => setShowRulers((r) => !r)}
        snapToGrid={snapToGrid}
        onToggleSnap={() => setSnapToGrid((s) => !s)}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((s) => !s)}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((i) => !i)}
        canUndo={historyPast.length > 0}
        canRedo={historyFuture.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        activeTool={activeTool}
        toolOptions={toolOptions}
        onChangeToolOptions={setToolOptions}
        selectedElementIds={selectedElementIds}
        selectedElementInfo={selectedElementInfo}
        hasClipboard={svgClipboard.length > 0}
        onNewProjectDialog={() => setNewDocOpen(true)}
        onOpenLibrary={() => setLibraryOpen(true)}
        onTriggerImportFile={() => importFileRef.current?.click()}
        onSaveProject={() => void handleSaveProject()}
        onSaveAsCopy={() => void handleSaveAsCopy()}
        onCreateCheckpoint={() => void handleCreateCheckpoint()}
        onRevertToSaved={handleRevertToSaved}
        onExportBundle={() =>
          exportProjectsBundleFile(project.title, [project], folders, {
            [project.id]: versions,
          })
        }
        recentProjects={recentProjects}
        onSelectProject={(p) => loadProjectIntoWorkspace(p, true)}
        onOpenSandbox={() => setSandboxOpen(true)}
        onCutSelection={handleCutSelection}
        onCopySelection={handleCopySelection}
        onPasteSelection={handlePasteSelection}
        onDuplicateSelection={handleDuplicateSelection}
        onDeleteSelection={handleDeleteSelection}
        onSelectAll={handleSelectAll}
        onDeselectAll={() => setSelectedElementIds([])}
        onSelectSimilarColor={handleSelectSimilarColor}
        onOpenCanvasSize={() => setCanvasSizeOpen(true)}
        onOpenColorAdjust={() => setColorAdjustOpen(true)}
        onTrimCanvas={() => {
          const bbox = getCanvasContentBBox();
          if (bbox) {
            commitSvgChange(trimCanvasToBounds(project.svg, bbox, 16), true);
            showToast("Trimmed canvas to artwork bounds");
          }
        }}
        onCenterArtwork={() => {
          const bbox = getCanvasContentBBox();
          if (bbox) {
            commitSvgChange(centerArtworkInViewBox(project.svg, bbox), true);
            showToast("Centered artwork in frame");
          }
        }}
        onFlipCanvas={(axis) => commitSvgChange(flipSvgCanvas(project.svg, axis), true)}
        onRotateCanvas={(deg) => commitSvgChange(rotateSvgCanvas(project.svg, deg), true)}
        onAddLayer={() => {
          commitSvgChange(addEmptyLayer(project.svg), true);
          showToast("Added new Inkscape layer");
        }}
        onDuplicateActiveLayer={() => {
          const targetId = activeLayerId || project.layers[project.layers.length - 1]?.id;
          if (targetId) {
            commitSvgChange(duplicateLayer(project.svg, targetId), true);
            showToast("Duplicated layer");
          }
        }}
        onMergeActiveLayerDown={() => {
          const targetId = activeLayerId || project.layers[project.layers.length - 1]?.id;
          if (targetId) {
            commitSvgChange(mergeLayerDown(project.svg, targetId), true);
          }
        }}
        onFlattenVisibleLayers={() => {
          commitSvgChange(flattenVisibleLayers(project.svg), true);
          showToast("Flattened visible layers");
        }}
        onMoveSelectionZ={(dir) => {
          if (selectedElementIds[0]) {
            commitSvgChange(moveElementZOrder(project.svg, selectedElementIds[0], dir), true);
          }
        }}
        onUpdateSelectedStyle={(patch) => {
          if (selectedElementIds.length) {
            commitSvgChange(setElementStyle(project.svg, selectedElementIds, patch), true);
          }
        }}
        isSaving={isSaving}
        onExportInkscapeSvg={() => {
          downloadInkscapeSvg(project.svg, project.title);
          showToast("Exported Inkscape SVG");
        }}
        onExportPlainSvg={() => {
          downloadPlainSvg(project.svg, project.title);
          showToast("Exported Plain Web SVG");
        }}
        onExportPng={(scale) => {
          downloadPngFromSvg(
            project.svg,
            project.title,
            scale,
            project.stats?.targetSize || 512,
            project.focusMode === "game-asset"
          )
            .then(() => showToast(`Exported ${scale}x PNG`))
            .catch(() => setErrorMsg("PNG export failed."));
        }}
        user={user}
        authReady={authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {/* Full-Stage Workspace */}
      {viewMode === "atlas" ? (
        <div className="flex-1 flex overflow-hidden">
          <SpriteAtlasStudio
            key={`${project.id}-${atlasSyncNonce}`}
            projectTitle={project.title}
            initialPrompt={prompt || project.prompt}
            initialNegativePrompt={negativePrompt || project.negativePrompt || ""}
            initialRecipe={project.atlasRecipe}
            providers={providers}
            selectedModelId={selectedModelId}
            onSelectModelId={setSelectedModelId}
            onSaveAtlasRecipe={(recipe: AtlasRecipe, neg: string) => {
              setNegativePrompt(neg);
              setProject((p) => ({
                ...p,
                assetType: "sprite-atlas",
                focusMode: "game-asset",
                negativePrompt: neg,
                atlasRecipe: recipe,
                updatedAt: Date.now(),
              }));
            }}
            onVectorizeCellToCanvas={(imageUrl, poseLabel) =>
              void handleVectorizeCellToCanvas(imageUrl, poseLabel)
            }
            onNotify={showToast}
            onError={setErrorMsg}
          />
        </div>
      ) : (
        <>
          {/* Desktop & Laptop 3-Pane Workspace */}
          <div className="hidden lg:flex flex-1 overflow-hidden relative">
            {sidebarOpen && (
              <GeneratorSidebar
                providers={providers}
                selectedModelId={selectedModelId}
                onSelectModelId={setSelectedModelId}
                focusMode={focusMode}
                onChangeFocusMode={setFocusMode}
                prompt={prompt}
                onChangePrompt={setPrompt}
                negativePrompt={negativePrompt}
                onChangeNegativePrompt={setNegativePrompt}
                aspectRatio={aspectRatio}
                onChangeAspectRatio={setAspectRatio}
                transparentBg={transparentBg}
                onChangeTransparentBg={setTransparentBg}
                nativeSvgLayering={nativeSvgLayering}
                onChangeNativeSvgLayering={setNativeSvgLayering}
                styleBias={styleBias}
                onChangeStyleBias={setStyleBias}
                traceSettings={traceSettings}
                onChangeTraceSettings={setTraceSettings}
                hasSourceImage={Boolean(project.sourceImageUrl)}
                onGenerate={handleGenerate}
                onUploadAndTrace={handleUploadAndTrace}
                onImportSvgText={handleImportSvgText}
                onOpenAtlasWithPrompt={() => {
                  setAtlasSyncNonce((n) => n + 1);
                  setViewMode("atlas");
                }}
                onReTrace={handleReTrace}
                onEnhancePrompt={handleEnhancePrompt}
                isGenerating={isGenerating}
                isReTracing={isReTracing}
                isEnhancing={isEnhancing}
              />
            )}

            <main className="flex-1 flex flex-col h-full min-w-0 relative">
              <ViewportCanvas
                project={project}
                viewMode={viewportMode}
                zoom={zoom}
                onChangeZoom={setZoom}
                showGrid={showGrid}
                showRulers={showRulers}
                snapToGrid={snapToGrid}
                activeTool={activeTool}
                onChangeTool={setActiveTool}
                toolOptions={toolOptions}
                onChangeToolOptions={setToolOptions}
                selectedElementIds={selectedElementIds}
                onChangeSelection={setSelectedElementIds}
                activeLayerId={activeLayerId}
                onUpdateSvg={commitSvgChange}
                onCut={handleCutSelection}
                onCopy={handleCopySelection}
                onPaste={handlePasteSelection}
                onDuplicate={handleDuplicateSelection}
                onDelete={handleDeleteSelection}
                onMoveZ={(dir) => {
                  if (selectedElementIds[0]) {
                    commitSvgChange(
                      moveElementZOrder(project.svg, selectedElementIds[0], dir),
                      true
                    );
                  }
                }}
                onSelectSimilarColor={handleSelectSimilarColor}
                isProcessing={isGenerating || isReTracing}
                processingLabel={processingLabel}
                svgContainerRef={svgContainerRef}
              />
            </main>

            {inspectorOpen && (
              <InspectorPanel
                project={project}
                activeLayerId={activeLayerId}
                onSelectLayer={setActiveLayerId}
                onUpdateSvg={commitSvgChange}
                onUpdateProjectMeta={(patch) =>
                  setProject((p) => ({ ...p, ...patch, updatedAt: Date.now() }))
                }
                folders={folders}
                versions={versions}
                loadingVersions={loadingVersions}
                onCreateCheckpoint={handleCreateCheckpoint}
                onRestoreVersion={handleRestoreVersion}
                onBranchVersion={handleBranchVersion}
                onDeleteVersion={handleDeleteVersion}
                onExportBundle={() =>
                  exportProjectsBundleFile(project.title, [project], folders, {
                    [project.id]: versions,
                  })
                }
                onOpenSandbox={() => setSandboxOpen(true)}
                onNotify={showToast}
              />
            )}
          </div>

          {/* Tablet / Mobile Layout */}
          <div className="flex lg:hidden flex-1 flex-col overflow-hidden relative">
            <div className="flex-1 overflow-hidden flex flex-col">
              {mobileTab === "generator" && (
                <GeneratorSidebar
                  providers={providers}
                  selectedModelId={selectedModelId}
                  onSelectModelId={setSelectedModelId}
                  focusMode={focusMode}
                  onChangeFocusMode={setFocusMode}
                  prompt={prompt}
                  onChangePrompt={setPrompt}
                  negativePrompt={negativePrompt}
                  onChangeNegativePrompt={setNegativePrompt}
                  aspectRatio={aspectRatio}
                  onChangeAspectRatio={setAspectRatio}
                  transparentBg={transparentBg}
                  onChangeTransparentBg={setTransparentBg}
                  nativeSvgLayering={nativeSvgLayering}
                  onChangeNativeSvgLayering={setNativeSvgLayering}
                  styleBias={styleBias}
                  onChangeStyleBias={setStyleBias}
                  traceSettings={traceSettings}
                  onChangeTraceSettings={setTraceSettings}
                  hasSourceImage={Boolean(project.sourceImageUrl)}
                  onGenerate={handleGenerate}
                  onUploadAndTrace={handleUploadAndTrace}
                  onImportSvgText={handleImportSvgText}
                  onOpenAtlasWithPrompt={() => {
                    setAtlasSyncNonce((n) => n + 1);
                    setViewMode("atlas");
                  }}
                  onReTrace={handleReTrace}
                  onEnhancePrompt={handleEnhancePrompt}
                  isGenerating={isGenerating}
                  isReTracing={isReTracing}
                  isEnhancing={isEnhancing}
                />
              )}
              {mobileTab === "canvas" && (
                <ViewportCanvas
                  project={project}
                  viewMode={viewportMode}
                  zoom={zoom}
                  onChangeZoom={setZoom}
                  showGrid={showGrid}
                  showRulers={showRulers}
                  snapToGrid={snapToGrid}
                  activeTool={activeTool}
                  onChangeTool={setActiveTool}
                  toolOptions={toolOptions}
                  onChangeToolOptions={setToolOptions}
                  selectedElementIds={selectedElementIds}
                  onChangeSelection={setSelectedElementIds}
                  activeLayerId={activeLayerId}
                  onUpdateSvg={commitSvgChange}
                  onCut={handleCutSelection}
                  onCopy={handleCopySelection}
                  onPaste={handlePasteSelection}
                  onDuplicate={handleDuplicateSelection}
                  onDelete={handleDeleteSelection}
                  onMoveZ={(dir) => {
                    if (selectedElementIds[0]) {
                      commitSvgChange(
                        moveElementZOrder(project.svg, selectedElementIds[0], dir),
                        true
                      );
                    }
                  }}
                  onSelectSimilarColor={handleSelectSimilarColor}
                  isProcessing={isGenerating || isReTracing}
                  processingLabel={processingLabel}
                  svgContainerRef={svgContainerRef}
                />
              )}
              {mobileTab === "inspector" && (
                <InspectorPanel
                  project={project}
                  activeLayerId={activeLayerId}
                  onSelectLayer={setActiveLayerId}
                  onUpdateSvg={commitSvgChange}
                  onUpdateProjectMeta={(patch) =>
                    setProject((p) => ({ ...p, ...patch, updatedAt: Date.now() }))
                  }
                  folders={folders}
                  versions={versions}
                  loadingVersions={loadingVersions}
                  onCreateCheckpoint={handleCreateCheckpoint}
                  onRestoreVersion={handleRestoreVersion}
                  onBranchVersion={handleBranchVersion}
                  onDeleteVersion={handleDeleteVersion}
                  onExportBundle={() =>
                    exportProjectsBundleFile(project.title, [project], folders, {
                      [project.id]: versions,
                    })
                  }
                  onOpenSandbox={() => setSandboxOpen(true)}
                  onNotify={showToast}
                />
              )}
            </div>

            <nav className="h-12 border-t border-white/[0.08] bg-[#111214] grid grid-cols-3 shrink-0">
              <button
                type="button"
                onClick={() => setMobileTab("generator")}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  mobileTab === "generator" ? "text-zinc-100" : "text-zinc-500"
                }`}
              >
                <Sliders className="w-4 h-4" />
                <span>Create</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("canvas")}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  mobileTab === "canvas" ? "text-zinc-100" : "text-zinc-500"
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>Canvas</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("inspector")}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  mobileTab === "inspector" ? "text-zinc-100" : "text-zinc-500"
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>Inspector</span>
              </button>
            </nav>
          </div>
        </>
      )}

      {/* Auto-Save Draft Recovery Banner */}
      {recoveredDraft && (
        <div className="fixed bottom-14 lg:bottom-4 left-4 z-50 bg-[#18181B] border border-sky-500/40 text-zinc-100 px-3.5 py-2.5 rounded-lg text-xs shadow-xl flex items-center gap-3">
          <RotateCcw className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>Unsaved draft recovered: &ldquo;{recoveredDraft.title}&rdquo;</span>
          <button
            type="button"
            onClick={() => {
              loadProjectIntoWorkspace(recoveredDraft, false);
              setRecoveredDraft(null);
              showToast("Restored auto-saved draft");
            }}
            className="px-2 py-1 rounded bg-zinc-100 text-zinc-950 font-semibold cursor-pointer"
          >
            Restore
          </button>
          <button
            type="button"
            onClick={() => {
              clearAutoSaveDraft();
              setRecoveredDraft(null);
            }}
            className="text-zinc-400 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Floating Notifications */}
      {errorMsg && (
        <div className="fixed bottom-14 lg:bottom-4 right-4 z-50 max-w-md bg-red-950/95 border border-red-800/80 text-red-100 px-3.5 py-2.5 rounded-lg text-xs shadow-xl flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span className="flex-1 leading-relaxed">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-300 hover:text-white cursor-pointer"
          >
            &times;
          </button>
        </div>
      )}

      {toastMsg && (
        <div className="fixed bottom-14 lg:bottom-4 left-1/2 -translate-x-1/2 z-50 bg-[#18181B] border border-white/[0.12] text-zinc-100 px-3.5 py-2 rounded-lg text-xs shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Project Hub Modal */}
      <LibraryDrawer
        isOpen={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        user={user}
        onSignIn={handleSignIn}
        cloudProjects={cloudProjects}
        localProjects={localProjects}
        folders={folders}
        loadingCloud={loadingCloud}
        onSelectProject={(selected) => loadProjectIntoWorkspace(selected, true)}
        onDuplicateProject={(item) => void handleDuplicateProjectItem(item)}
        onSyncLocalToCloud={(item) => void handleSyncLocalToCloud(item)}
        onDeleteProjects={(targets) => void handleDeleteProjects(targets)}
        onCreateFolder={(name) => void handleCreateFolder(name)}
        onDeleteFolder={(id) => void handleDeleteFolder(id)}
        onBulkMoveToFolder={(targets, folderId) => void handleBulkMoveToFolder(targets, folderId)}
        onBulkChangeStatus={(targets, status) => void handleBulkChangeStatus(targets, status)}
        onBulkExportBundle={(targets) =>
          exportProjectsBundleFile(
            targets.length === 1 ? targets[0].title : "aether-asset-pack",
            targets,
            folders
          )
        }
        onImportBundleText={handleImportBundleText}
        onToggleStar={(item) => void handleToggleStar(item)}
      />

      {/* New Blank / Preset Dialog */}
      <NewProjectDialog
        isOpen={newDocOpen}
        onClose={() => setNewDocOpen(false)}
        onCreate={({ title, width, height, bg, openAtlas }) => {
          const blankSvg = createBlankInkscapeSvg(width, height, bg);
          const inspected = inspectSvgClient(blankSvg);
          const now = Date.now();
          const blank: StudioProject = {
            id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
            title,
            prompt: "",
            assetType: openAtlas ? "sprite-atlas" : "vector",
            status: "draft",
            tags: [],
            folderId: null,
            focusMode: openAtlas ? "game-asset" : "vector",
            modelId: selectedModelId,
            aspectRatio: width === height ? "1:1" : "16:9",
            pipeline: "Blank Studio Document",
            svg: blankSvg,
            palette: inspected.palette,
            layers: inspected.layers,
            stats: inspected.stats,
            traceSettings,
            createdAt: now,
            updatedAt: now,
            storageSource: "local",
          };
          loadProjectIntoWorkspace(blank, false);
          if (openAtlas) setViewMode("atlas");
          showToast(`Created "${title}" (${width}×${height})`);
        }}
      />

      {/* Canvas Size Dialog */}
      <CanvasSizeDialog
        key={`${canvasSizeOpen}-${currentViewBox.w}-${currentViewBox.h}`}
        isOpen={canvasSizeOpen}
        initialWidth={Math.round(currentViewBox.w)}
        initialHeight={Math.round(currentViewBox.h)}
        onClose={() => setCanvasSizeOpen(false)}
        onApply={(w, h, anchorCenter) => {
          commitSvgChange(resizeCanvasViewBox(project.svg, w, h, anchorCenter), true);
          showToast(`Resized canvas to ${w}×${h}`);
        }}
      />

      {/* Hue / Saturation / Recolor Dialog */}
      <ColorAdjustDialog
        isOpen={colorAdjustOpen}
        onClose={() => setColorAdjustOpen(false)}
        onApply={(opts) => {
          commitSvgChange(adjustSvgColors(project.svg, opts), true);
          showToast("Applied HSL color adjustment");
        }}
      />

      <WebGameModal
        isOpen={sandboxOpen}
        project={project}
        onClose={() => setSandboxOpen(false)}
      />
    </div>
  );
}

export default function Page() {
  return (
    <StudioErrorBoundary>
      <GraphiteStudioWorkspace />
    </StudioErrorBoundary>
  );
}
