"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { signInWithPopup, signOut } from "firebase/auth";
import { auth, db, googleProvider } from "@/lib/firebase";
import { handleFirestoreError, OperationType } from "@/lib/firestore-errors";
import { downloadFile, slugifyFilename } from "@/lib/export-utils";
import { sanitizeSvg } from "@/lib/svg-sanitizer";
import {
  DEFAULT_TRACE_SETTINGS,
  type AtlasRecipe,
  type PortableProjectBundle,
  type ProjectFolder,
  type ProjectStatus,
  type ProjectVersion,
  type StudioProject,
} from "@/lib/vector-types";

const LOCAL_STORAGE_KEY = "graphite_vector_studio_projects_v2";
const LEGACY_LOCAL_KEY = "graphite_vector_studio_projects_v1";
const LOCAL_FOLDERS_KEY = "graphite_vector_studio_folders_v1";
const LOCAL_VERSIONS_KEY = "graphite_vector_studio_versions_v1";
const AUTOSAVE_DRAFT_KEY = "graphite_vector_studio_autosave_draft_v1";

const MAX_LOCAL_PROJECTS = 25;
const MAX_LOCAL_VERSIONS_PER_PROJECT = 15;
const MAX_CLOUD_SVG_BYTES = 720_000;

export async function signInWithGooglePopup() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutStudio() {
  return signOut(auth);
}

// ---------- Auto-Save Draft Recovery ----------

export function saveAutoSaveDraft(project: StudioProject): void {
  if (typeof window === "undefined") return;
  try {
    const compact: StudioProject = {
      ...project,
      sourceImageUrl: undefined,
    };
    window.localStorage.setItem(AUTOSAVE_DRAFT_KEY, JSON.stringify(compact));
  } catch {
    // ignore storage pressure
  }
}

export function loadAutoSaveDraft(): StudioProject | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTOSAVE_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudioProject;
    if (!parsed || typeof parsed.svg !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearAutoSaveDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(AUTOSAVE_DRAFT_KEY);
  } catch {
    // ignore
  }
}

// ---------- Local Projects ----------

export function loadLocalProjects(): StudioProject[] {
  if (typeof window === "undefined") return [];
  try {
    const raw =
      window.localStorage.getItem(LOCAL_STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((p) => ({ ...p, storageSource: "local" as const }));
  } catch {
    return [];
  }
}

export function saveLocalProject(project: StudioProject): StudioProject[] {
  const existing = loadLocalProjects().filter((p) => p.id !== project.id);
  const compact: StudioProject = {
    ...project,
    sourceImageUrl: undefined,
    storageSource: "local",
  };
  const next = [compact, ...existing].slice(0, MAX_LOCAL_PROJECTS);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      try {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next.slice(0, 6)));
      } catch {
        // ignore
      }
    }
  }
  return next;
}

export function deleteLocalProject(projectId: string): StudioProject[] {
  const next = loadLocalProjects().filter((p) => p.id !== projectId);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

// ---------- Local Folders ----------

export function loadLocalFolders(): ProjectFolder[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalFolder(folder: ProjectFolder): ProjectFolder[] {
  const existing = loadLocalFolders().filter((f) => f.id !== folder.id);
  const next = [folder, ...existing];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCAL_FOLDERS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function deleteLocalFolder(folderId: string): ProjectFolder[] {
  const next = loadLocalFolders().filter((f) => f.id !== folderId);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCAL_FOLDERS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

// ---------- Local Version Checkpoints ----------

function readAllLocalVersionsMap(): Record<string, ProjectVersion[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_VERSIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllLocalVersionsMap(map: Record<string, ProjectVersion[]>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_VERSIONS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function loadLocalVersions(projectId: string): ProjectVersion[] {
  const map = readAllLocalVersionsMap();
  return Array.isArray(map[projectId]) ? map[projectId] : [];
}

export function saveLocalVersion(version: ProjectVersion): ProjectVersion[] {
  const map = readAllLocalVersionsMap();
  const prev = Array.isArray(map[version.projectId]) ? map[version.projectId] : [];
  const next = [version, ...prev.filter((v) => v.id !== version.id)].slice(
    0,
    MAX_LOCAL_VERSIONS_PER_PROJECT
  );
  map[version.projectId] = next;
  writeAllLocalVersionsMap(map);
  return next;
}

export function deleteLocalVersion(projectId: string, versionId: string): ProjectVersion[] {
  const map = readAllLocalVersionsMap();
  const prev = Array.isArray(map[projectId]) ? map[projectId] : [];
  const next = prev.filter((v) => v.id !== versionId);
  map[projectId] = next;
  writeAllLocalVersionsMap(map);
  return next;
}

// ---------- Thumbnail Helper ----------

async function generateCompactThumbnail(svg: string): Promise<string> {
  if (typeof window === "undefined") return "";
  return new Promise((resolve) => {
    try {
      const clean = sanitizeSvg(svg);
      const blob = new Blob([clean], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = 256;
          canvas.height = 256;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, 256, 256);
            const webp = canvas.toDataURL("image/webp", 0.72);
            URL.revokeObjectURL(url);
            resolve(webp.length <= 160_000 ? webp : "");
            return;
          }
        } catch {
          // ignore
        }
        URL.revokeObjectURL(url);
        resolve("");
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve("");
      };
      img.src = url;
    } catch {
      resolve("");
    }
  });
}

// ---------- Cloud Folders (Firestore /folders) ----------

export async function fetchCloudFolders(uid: string): Promise<ProjectFolder[]> {
  const path = "folders";
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(40));
    const snap = await getDocs(q);
    const items: ProjectFolder[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        name: String(data.name || "Untitled Folder"),
        color: typeof data.color === "string" ? data.color : undefined,
        createdAt: data.createdAt?.toMillis?.() || Date.now(),
        updatedAt: data.updatedAt?.toMillis?.() || Date.now(),
      };
    });
    return items.sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCloudFolder(
  uid: string,
  folder: ProjectFolder,
  isExisting: boolean
): Promise<ProjectFolder> {
  const safeId = /^[a-zA-Z0-9_\-]+$/.test(folder.id)
    ? folder.id.slice(0, 120)
    : `fld_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const ref = doc(db, "folders", safeId);
  const payload = {
    ownerId: uid,
    name: (folder.name || "Asset Pack").trim().slice(0, 80),
    color: (folder.color || "#A1A1AA").slice(0, 16),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isExisting) {
      await setDoc(ref, payload, { merge: true });
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
    return { ...folder, id: safeId, ownerId: uid, updatedAt: Date.now() };
  } catch (err) {
    handleFirestoreError(
      err,
      isExisting ? OperationType.UPDATE : OperationType.CREATE,
      `folders/${safeId}`
    );
  }
}

export async function deleteCloudFolder(folderId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "folders", folderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `folders/${folderId}`);
  }
}

// ---------- Cloud Projects (Firestore /projects) ----------

function sanitizeAtlasRecipeForCloud(recipe?: AtlasRecipe) {
  if (!recipe) return undefined;
  return {
    cols: Math.max(1, Math.min(16, Math.round(recipe.cols || 4))),
    rowsCount: Math.max(1, Math.min(16, Math.round(recipe.rowsCount || 4))),
    cellSize: Math.max(32, Math.min(1024, Math.round(recipe.cellSize || 256))),
    characterPrompt: (recipe.characterPrompt || "").slice(0, 3800),
    outfitPrompt: (recipe.outfitPrompt || "").slice(0, 1800),
    cameraPrompt: (recipe.cameraPrompt || "").slice(0, 900),
    stylePrompt: (recipe.stylePrompt || "").slice(0, 900),
    negativePrompt: (recipe.negativePrompt || "").slice(0, 3800),
    rowSpecs: (recipe.rowSpecs || []).slice(0, 16).map((r, idx) => ({
      index: idx,
      name: String(r.name || `ROW_${idx + 1}`).slice(0, 48),
      loop: Boolean(r.loop),
      fps: Math.max(1, Math.min(30, Math.round(r.fps || 8))),
      poses: Array.isArray(r.poses) ? r.poses.slice(0, 16).map((p) => String(p).slice(0, 200)) : [],
    })),
  };
}

export async function fetchCloudProjects(uid: string): Promise<StudioProject[]> {
  const path = "projects";
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(40));
    const snap = await getDocs(q);
    const items: StudioProject[] = snap.docs.map((d) => {
      const data = d.data();
      const status = (
        ["draft", "in-progress", "review", "approved"].includes(String(data.status))
          ? String(data.status)
          : "draft"
      ) as ProjectStatus;

      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        title: String(data.title || "Untitled Vector"),
        prompt: String(data.prompt || ""),
        negativePrompt: typeof data.negativePrompt === "string" ? data.negativePrompt : undefined,
        notes: typeof data.notes === "string" ? data.notes : undefined,
        assetType:
          data.assetType === "sprite-atlas" || data.assetType === "game-asset"
            ? data.assetType
            : data.focusMode === "game-asset"
            ? "game-asset"
            : "vector",
        folderId: typeof data.folderId === "string" && data.folderId ? data.folderId : null,
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        status,
        starred: Boolean(data.starred),
        versionCount: Number(data.versionCount) || 0,
        focusMode: data.focusMode === "game-asset" ? "game-asset" : "vector",
        modelId: String(data.modelId || "gemini-4-hydrogen"),
        aspectRatio: String(data.aspectRatio || "1:1"),
        pipeline: "Cloud Saved SVG",
        svg: String(data.svg || ""),
        thumbnailDataUrl:
          typeof data.thumbnailDataUrl === "string" ? data.thumbnailDataUrl : undefined,
        palette: Array.isArray(data.palette) ? data.palette.map(String) : [],
        layers: [],
        stats: {
          layerCount: Number(data.layerCount) || 1,
          pathCount: Number(data.pathCount) || 0,
          nodeCount: 0,
          targetSize: Number(data.targetSize) || 512,
          byteSize: typeof data.svg === "string" ? data.svg.length : 0,
        },
        traceSettings: {
          ...DEFAULT_TRACE_SETTINGS,
          ...(data.traceSettings || {}),
        },
        atlasRecipe: data.atlasRecipe || undefined,
        createdAt: data.createdAt?.toMillis?.() || Date.now(),
        updatedAt: data.updatedAt?.toMillis?.() || Date.now(),
        storageSource: "cloud",
      };
    });
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCloudProject(
  uid: string,
  project: StudioProject,
  isExistingCloudDoc: boolean
): Promise<{ savedProject: StudioProject; warning?: string }> {
  const cleanSvg = sanitizeSvg(project.svg);
  const svgBytes = new Blob([cleanSvg]).size;

  if (svgBytes > MAX_CLOUD_SVG_BYTES) {
    saveLocalProject(project);
    return {
      savedProject: { ...project, storageSource: "local" },
      warning: `SVG is ${(svgBytes / 1024).toFixed(0)}KB (exceeds 720KB cloud cap). Saved locally—simplify via SVGO to sync to cloud.`,
    };
  }

  const safeId = /^[a-zA-Z0-9_\-]+$/.test(project.id)
    ? project.id.slice(0, 120)
    : `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const thumbnailDataUrl =
    project.thumbnailDataUrl && project.thumbnailDataUrl.length <= 160_000
      ? project.thumbnailDataUrl
      : await generateCompactThumbnail(cleanSvg);

  const cleanTraceSettings = {
    mode: project.traceSettings.mode === "cutout" ? "cutout" : "stacked",
    colorPrecision: Math.max(1, Math.min(8, Math.round(project.traceSettings.colorPrecision || 6))),
    filterSpeckle: Math.max(0, Math.min(32, Math.round(project.traceSettings.filterSpeckle || 4))),
    cornerThreshold: Math.max(0, Math.min(180, Math.round(project.traceSettings.cornerThreshold || 55))),
    spliceThreshold: Math.max(0, Math.min(180, Math.round(project.traceSettings.spliceThreshold || 45))),
    removeBackground: Boolean(project.traceSettings.removeBackground),
    svgoPrecision: Math.max(0, Math.min(4, Math.round(project.traceSettings.svgoPrecision || 2))),
    numColors: Math.max(2, Math.min(32, Math.round(project.traceSettings.numColors || 10))),
  };

  const docRef = doc(db, "projects", safeId);
  const cleanAtlas = sanitizeAtlasRecipeForCloud(project.atlasRecipe);

  const payloadBase: Record<string, unknown> = {
    ownerId: uid,
    title: (project.title || "Untitled Vector").trim().slice(0, 140),
    prompt: (project.prompt || "").slice(0, 4000),
    negativePrompt: (project.negativePrompt || "").slice(0, 4000),
    notes: (project.notes || "").slice(0, 4000),
    assetType: project.assetType || (project.focusMode === "game-asset" ? "game-asset" : "vector"),
    folderId: project.folderId ? String(project.folderId).slice(0, 120) : "",
    tags: (project.tags || []).slice(0, 12).map((t) => String(t).slice(0, 40)),
    status: project.status || "draft",
    starred: Boolean(project.starred),
    versionCount: Math.max(0, Math.min(500, Math.round(project.versionCount || 0))),
    focusMode: project.focusMode === "game-asset" ? "game-asset" : "vector",
    modelId: (project.modelId || "gemini-4-hydrogen").slice(0, 100),
    aspectRatio: (project.aspectRatio || "1:1").slice(0, 16),
    svg: cleanSvg,
    thumbnailDataUrl: thumbnailDataUrl || "",
    palette: (project.palette || []).slice(0, 16).map((c) => String(c).slice(0, 16)),
    pathCount: Math.max(0, Math.min(100000, Math.round(project.stats?.pathCount || 0))),
    layerCount: Math.max(0, Math.min(256, Math.round(project.stats?.layerCount || 1))),
    targetSize: Math.max(16, Math.min(8192, Math.round(project.stats?.targetSize || 512))),
    traceSettings: cleanTraceSettings,
    ...(cleanAtlas ? { atlasRecipe: cleanAtlas } : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isExistingCloudDoc) {
      await setDoc(docRef, payloadBase, { merge: true });
    } else {
      await setDoc(docRef, {
        ...payloadBase,
        createdAt: serverTimestamp(),
      });
    }

    return {
      savedProject: {
        ...project,
        id: safeId,
        ownerId: uid,
        svg: cleanSvg,
        thumbnailDataUrl: thumbnailDataUrl || undefined,
        updatedAt: Date.now(),
        storageSource: "cloud",
      },
    };
  } catch (err) {
    handleFirestoreError(
      err,
      isExistingCloudDoc ? OperationType.UPDATE : OperationType.CREATE,
      `projects/${safeId}`
    );
  }
}

export async function deleteCloudProject(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, "projects", projectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Cloud Version Checkpoints (Firestore /projects/{projectId}/versions) ----------

export async function fetchCloudVersions(
  uid: string,
  projectId: string
): Promise<ProjectVersion[]> {
  const path = `projects/${projectId}/versions`;
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(20));
    const snap = await getDocs(q);
    const items: ProjectVersion[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        projectId,
        ownerId: String(data.ownerId || uid),
        label: String(data.label || "Checkpoint"),
        note: typeof data.note === "string" ? data.note : undefined,
        svg: String(data.svg || ""),
        prompt: String(data.prompt || ""),
        negativePrompt:
          typeof data.negativePrompt === "string" ? data.negativePrompt : undefined,
        pathCount: Number(data.pathCount) || 0,
        layerCount: Number(data.layerCount) || 1,
        thumbnailDataUrl:
          typeof data.thumbnailDataUrl === "string" ? data.thumbnailDataUrl : undefined,
        createdAt: data.createdAt?.toMillis?.() || Date.now(),
      };
    });
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCloudVersion(
  uid: string,
  projectId: string,
  version: ProjectVersion
): Promise<ProjectVersion> {
  const safeId = /^[a-zA-Z0-9_\-]+$/.test(version.id)
    ? version.id.slice(0, 120)
    : `ver_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanSvg = sanitizeSvg(version.svg);
  const path = `projects/${projectId}/versions/${safeId}`;
  const thumb =
    version.thumbnailDataUrl && version.thumbnailDataUrl.length <= 160_000
      ? version.thumbnailDataUrl
      : await generateCompactThumbnail(cleanSvg);

  try {
    await setDoc(doc(db, "projects", projectId, "versions", safeId), {
      ownerId: uid,
      projectId,
      label: (version.label || "Checkpoint").trim().slice(0, 120),
      note: (version.note || "").slice(0, 500),
      svg: cleanSvg,
      prompt: (version.prompt || "").slice(0, 4000),
      negativePrompt: (version.negativePrompt || "").slice(0, 4000),
      pathCount: Math.max(0, Math.min(100000, Math.round(version.pathCount || 0))),
      layerCount: Math.max(0, Math.min(256, Math.round(version.layerCount || 1))),
      thumbnailDataUrl: thumb || "",
      createdAt: serverTimestamp(),
    });
    return { ...version, id: safeId, ownerId: uid, svg: cleanSvg, createdAt: Date.now() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudVersion(
  projectId: string,
  versionId: string
): Promise<void> {
  const path = `projects/${projectId}/versions/${versionId}`;
  try {
    await deleteDoc(doc(db, "projects", projectId, "versions", versionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Portable .aetherproj.json Backup & Restore ----------

export function exportProjectsBundleFile(
  filenamePrefix: string,
  projects: StudioProject[],
  folders: ProjectFolder[],
  versionsMap: Record<string, ProjectVersion[]> = {}
) {
  const folderIdsUsed = new Set(
    projects.map((p) => p.folderId).filter((id): id is string => Boolean(id))
  );
  const bundle: PortableProjectBundle = {
    format: "aetherproj",
    version: 1,
    exportedAt: Date.now(),
    folders: folders.filter((f) => folderIdsUsed.has(f.id)),
    projects: projects.map((p) => ({
      project: { ...p, sourceImageUrl: undefined },
      versions: versionsMap[p.id] || loadLocalVersions(p.id),
    })),
  };

  downloadFile(
    JSON.stringify(bundle, null, 2),
    `${slugifyFilename(filenamePrefix)}.aetherproj.json`,
    "application/json;charset=utf-8"
  );
}

export function parseAndSanitizeBundleJson(rawText: string): {
  folders: ProjectFolder[];
  projects: StudioProject[];
  versionsByProject: Record<string, ProjectVersion[]>;
} {
  const parsed = JSON.parse(rawText) as PortableProjectBundle;
  if (!parsed || parsed.format !== "aetherproj" || !Array.isArray(parsed.projects)) {
    throw new Error("File is not a valid .aetherproj.json bundle.");
  }

  const folders: ProjectFolder[] = (Array.isArray(parsed.folders) ? parsed.folders : []).map(
    (f) => ({
      id: String(f.id || `fld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
      name: String(f.name || "Imported Pack").slice(0, 80),
      color: f.color,
      createdAt: Number(f.createdAt) || Date.now(),
      updatedAt: Date.now(),
    })
  );

  const projects: StudioProject[] = [];
  const versionsByProject: Record<string, ProjectVersion[]> = {};

  for (const entry of parsed.projects) {
    const p = entry?.project;
    if (!p || typeof p.svg !== "string") continue;
    const cleanSvg = sanitizeSvg(p.svg);
    if (!cleanSvg) continue;
    const newId = String(
      p.id || `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    );
    projects.push({
      ...p,
      id: newId,
      svg: cleanSvg,
      storageSource: "local",
      updatedAt: Date.now(),
    });
    if (Array.isArray(entry.versions)) {
      versionsByProject[newId] = entry.versions
        .map((v) => ({
          ...v,
          projectId: newId,
          svg: sanitizeSvg(v.svg),
        }))
        .filter((v) => Boolean(v.svg));
    }
  }

  return { folders, projects, versionsByProject };
}
