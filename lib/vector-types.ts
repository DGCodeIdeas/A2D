export type FocusMode = "vector" | "game-asset";
export type TraceMode = "cutout" | "stacked";
export type EngineCategory = "gemini-free" | "community-free" | "env-provider" | "gemini-paid" | "upload";
export type PipelineKind = "direct-svg" | "image-to-svg" | "native-svg-layering" | "upload-to-svg";

export type ProjectStatus = "draft" | "in-progress" | "review" | "approved";
export type AssetType = "vector" | "game-asset" | "sprite-atlas";
export type LayerBlendMode = "normal" | "multiply" | "screen" | "overlay" | "darken" | "lighten";

export type CanvasTool =
  | "select"
  | "pen"
  | "rect"
  | "round-rect"
  | "ellipse"
  | "line"
  | "polygon"
  | "text"
  | "bucket"
  | "eyedropper"
  | "eraser"
  | "pan";

export interface ToolDrawOptions {
  fill: string;
  stroke: string;
  strokeWidth: number;
  cornerRadius: number;
  fontSize: number;
  opacity: number;
}

export const DEFAULT_TOOL_OPTIONS: ToolDrawOptions = {
  fill: "#A1A1AA",
  stroke: "#FAFAFA",
  strokeWidth: 2,
  cornerRadius: 12,
  fontSize: 28,
  opacity: 1,
};

export interface TraceSettings {
  mode: TraceMode;
  numColors: number;
  colorPrecision: number;
  filterSpeckle: number;
  cornerThreshold: number;
  spliceThreshold: number;
  removeBackground: boolean;
  svgoPrecision: number;
}

export const DEFAULT_TRACE_SETTINGS: TraceSettings = {
  mode: "stacked",
  numColors: 10,
  colorPrecision: 6,
  filterSpeckle: 4,
  cornerThreshold: 55,
  spliceThreshold: 45,
  removeBackground: true,
  svgoPrecision: 2,
};

export interface VectorLayer {
  id: string;
  label: string;
  color: string;
  pathCount: number;
  visible: boolean;
  opacity?: number;
  blendMode?: LayerBlendMode;
  locked?: boolean;
  stroke?: string;
  strokeWidth?: number;
}

export interface VectorStats {
  layerCount: number;
  pathCount: number;
  nodeCount: number;
  targetSize: number;
  targetWidth?: number;
  targetHeight?: number;
  byteSize: number;
}

export interface AtlasRowSpec {
  index: number;
  name: string;
  loop: boolean;
  fps: number;
  poses: string[];
}

export interface AtlasRecipe {
  cols: number;
  rowsCount: number;
  cellSize: number;
  characterPrompt: string;
  outfitPrompt?: string;
  cameraPrompt: string;
  stylePrompt: string;
  negativePrompt: string;
  rowSpecs: AtlasRowSpec[];
}

export type AtlasGenerationMode = "anchor-batch" | "single-shot" | "manual";

export interface AtlasCell {
  row: number;
  col: number;
  posePrompt: string;
  imageUrl?: string;
  svg?: string;
  offsetX: number;
  offsetY: number;
  scale: number;
  bbox?: { x: number; y: number; w: number; h: number };
  status: "empty" | "generating" | "ready" | "error";
  error?: string;
}

export interface SpriteAtlasState extends AtlasRecipe {
  anchorImageUrl?: string;
  generationMode: AtlasGenerationMode;
  autoAlignBaseline: boolean;
  marginPx: number;
  backgroundStyle: "transparent" | "solid-dark" | "solid-light";
  cells: AtlasCell[];
  parseNotes?: string;
}

export interface StudioProject {
  id: string;
  ownerId?: string;
  title: string;
  prompt: string;
  negativePrompt?: string;
  notes?: string;
  assetType?: AssetType;
  folderId?: string | null;
  tags?: string[];
  status?: ProjectStatus;
  starred?: boolean;
  versionCount?: number;
  focusMode: FocusMode;
  modelId: string;
  modelName?: string;
  aspectRatio: string;
  pipeline: string;
  svg: string;
  plainSvg?: string;
  sourceImageUrl?: string;
  thumbnailDataUrl?: string;
  palette: string[];
  layers: VectorLayer[];
  stats: VectorStats;
  traceSettings: TraceSettings;
  atlasRecipe?: AtlasRecipe;
  createdAt: number;
  updatedAt: number;
  storageSource?: "cloud" | "local" | "template";
}

export interface ProjectFolder {
  id: string;
  ownerId?: string;
  name: string;
  color?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ProjectVersion {
  id: string;
  projectId: string;
  ownerId?: string;
  label: string;
  note?: string;
  svg: string;
  prompt: string;
  negativePrompt?: string;
  pathCount: number;
  layerCount: number;
  thumbnailDataUrl?: string;
  createdAt: number;
}

export interface PortableProjectBundle {
  format: "aetherproj";
  version: 1;
  exportedAt: number;
  folders: ProjectFolder[];
  projects: Array<{
    project: StudioProject;
    versions?: ProjectVersion[];
  }>;
}

export interface AIProviderOption {
  id: string;
  name: string;
  provider: string;
  category: EngineCategory;
  pipelineKind: PipelineKind;
  shortDesc: string;
  available: boolean;
  unavailableReason?: string;
  supportsAspectRatio: boolean;
  supportsDirectLayering?: boolean;
  supportsNegativePrompt?: boolean;
  supportsReferenceImage?: boolean;
}
