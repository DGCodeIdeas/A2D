import { DEFAULT_TRACE_SETTINGS, type StudioProject } from "@/lib/vector-types";

export const STARTER_TEMPLATES: StudioProject[] = [
  {
    id: "template-geometric-owl",
    title: "Geometric Studio Crest",
    prompt: "Minimalist symmetrical vector owl emblem with layered slate feathers and warm gold irises",
    focusMode: "vector",
    modelId: "template",
    modelName: "Starter Vector Template",
    aspectRatio: "1:1",
    pipeline: "Native Inkscape SVG",
    palette: ["#18181B", "#3F3F46", "#A1A1AA", "#F4F4F5", "#F59E0B"],
    stats: { layerCount: 4, pathCount: 14, nodeCount: 92, targetSize: 512, byteSize: 2180 },
    layers: [
      { id: "layer-crest-base", label: "Shield Silhouette", color: "#18181B", pathCount: 3, visible: true },
      { id: "layer-wings", label: "Wing Geometry", color: "#3F3F46", pathCount: 4, visible: true },
      { id: "layer-face", label: "Head & Beak", color: "#E4E4E7", pathCount: 4, visible: true },
      { id: "layer-accents", label: "Iris & Specular Highlights", color: "#F59E0B", pathCount: 3, visible: true },
    ],
    traceSettings: DEFAULT_TRACE_SETTINGS,
    createdAt: 1730000000000,
    updatedAt: 1730000000000,
    storageSource: "template",
    svg: `<svg version="1.1" width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd">
  <sodipodi:namedview id="namedview-studio" pagecolor="#09090b" bordercolor="#3f3f46" inkscape:pageopacity="0" inkscape:pagecheckerboard="1" inkscape:deskcolor="#09090b" inkscape:document-units="px" showgrid="false" />
  <g inkscape:groupmode="layer" id="layer-crest-base" inkscape:label="Shield Silhouette">
    <path d="M256 44 L424 118 L404 316 C394 402 330 454 256 476 C182 454 118 402 108 316 L88 118 Z" fill="#18181B" stroke="#3F3F46" stroke-width="6" />
    <path d="M256 72 L396 134 L378 308 C370 380 316 424 256 444 C196 424 142 380 134 308 L116 134 Z" fill="#27272A" />
  </g>
  <g inkscape:groupmode="layer" id="layer-wings" inkscape:label="Wing Geometry">
    <path d="M138 224 C138 292 174 366 244 398 L244 236 Z" fill="#3F3F46" />
    <path d="M374 224 C374 292 338 366 268 398 L268 236 Z" fill="#52525B" />
    <path d="M156 264 L224 296 L224 342 C188 324 166 294 156 264 Z" fill="#71717A" />
    <path d="M356 264 L288 296 L288 342 C324 324 346 294 356 264 Z" fill="#A1A1AA" />
  </g>
  <g inkscape:groupmode="layer" id="layer-face" inkscape:label="Head &amp; Beak">
    <path d="M154 134 L212 162 L256 150 L300 162 L358 134 L344 226 C322 252 288 264 256 264 C224 264 190 252 168 226 Z" fill="#E4E4E7" />
    <circle cx="206" cy="204" r="34" fill="#18181B" />
    <circle cx="306" cy="204" r="34" fill="#18181B" />
    <polygon points="256,216 272,238 256,268 240,238" fill="#52525B" />
  </g>
  <g inkscape:groupmode="layer" id="layer-accents" inkscape:label="Iris &amp; Specular Highlights">
    <circle cx="206" cy="204" r="18" fill="#F59E0B" />
    <circle cx="306" cy="204" r="18" fill="#F59E0B" />
    <circle cx="212" cy="197" r="6" fill="#FAFAFA" />
    <circle cx="312" cy="197" r="6" fill="#FAFAFA" />
  </g>
</svg>`,
  },
  {
    id: "template-waystone-shrine",
    title: "Isometric Waystone Monolith",
    prompt: "Isometric ancient stone monolith with glowing cyan runes and moss pedestal",
    focusMode: "game-asset",
    modelId: "template",
    modelName: "Starter Game Asset",
    aspectRatio: "1:1",
    pipeline: "Native Inkscape SVG",
    palette: ["#1E293B", "#334155", "#475569", "#22D3EE", "#10B981"],
    stats: { layerCount: 4, pathCount: 16, nodeCount: 84, targetSize: 512, byteSize: 2290 },
    layers: [
      { id: "layer-shadow", label: "Contact Shadow", color: "#09090B", pathCount: 1, visible: true },
      { id: "layer-plinth", label: "Stone Plinth & Monolith", color: "#334155", pathCount: 8, visible: true },
      { id: "layer-moss", label: "Surface Moss & Cracks", color: "#10B981", pathCount: 3, visible: true },
      { id: "layer-runes", label: "Luminous Runes", color: "#22D3EE", pathCount: 4, visible: true },
    ],
    traceSettings: DEFAULT_TRACE_SETTINGS,
    createdAt: 1730000000001,
    updatedAt: 1730000000001,
    storageSource: "template",
    svg: `<svg version="1.1" width="512" height="512" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd">
  <sodipodi:namedview id="namedview-studio" pagecolor="#09090b" bordercolor="#3f3f46" inkscape:pageopacity="0" inkscape:pagecheckerboard="1" inkscape:deskcolor="#09090b" inkscape:document-units="px" showgrid="false" />
  <g inkscape:groupmode="layer" id="layer-shadow" inkscape:label="Contact Shadow">
    <ellipse cx="64" cy="112" rx="44" ry="12" fill="#020617" opacity="0.65" />
  </g>
  <g inkscape:groupmode="layer" id="layer-plinth" inkscape:label="Stone Plinth &amp; Monolith">
    <polygon points="64,96 96,108 64,118 32,108" fill="#334155" />
    <polygon points="32,108 64,118 64,122 32,112" fill="#1E293B" />
    <polygon points="64,118 96,108 96,112 64,122" fill="#0F172A" />
    <polygon points="64,88 86,96 64,104 42,96" fill="#475569" />
    <polygon points="64,22 64,92 46,97 49,28" fill="#334155" />
    <polygon points="64,22 80,29 78,97 64,92" fill="#1E293B" />
    <polygon points="64,12 49,28 64,22" fill="#64748B" />
    <polygon points="64,12 64,22 80,29" fill="#475569" />
  </g>
  <g inkscape:groupmode="layer" id="layer-moss" inkscape:label="Surface Moss &amp; Cracks">
    <circle cx="46" cy="99" r="3" fill="#10B981" />
    <circle cx="80" cy="103" r="2.5" fill="#059669" />
    <polyline points="54,40 57,49 53,56 58,64" stroke="#0F172A" stroke-width="1.2" fill="none" />
  </g>
  <g inkscape:groupmode="layer" id="layer-runes" inkscape:label="Luminous Runes">
    <polygon points="64,46 69,54 64,62 59,54" fill="#A5F3FC" />
    <line x1="64" y1="42" x2="64" y2="74" stroke="#22D3EE" stroke-width="1.6" stroke-linecap="round" />
    <line x1="57" y1="58" x2="71" y2="58" stroke="#22D3EE" stroke-width="1.4" stroke-linecap="round" />
    <circle cx="64" cy="96" r="2.2" fill="#67E8F9" />
  </g>
</svg>`,
  },
  {
    id: "template-star-elixir",
    title: "Alchemical Starlight Flask",
    prompt: "Stylized faceted glass potion vial with violet elixir, brass collar, and specular highlight",
    focusMode: "game-asset",
    modelId: "template",
    modelName: "Starter Game Asset",
    aspectRatio: "1:1",
    pipeline: "Native Inkscape SVG",
    palette: ["#3B0764", "#7E22CE", "#C084FC", "#F59E0B", "#FEF08A"],
    stats: { layerCount: 4, pathCount: 12, nodeCount: 68, targetSize: 512, byteSize: 1840 },
    layers: [
      { id: "layer-vial-shadow", label: "Drop Shadow", color: "#09090B", pathCount: 1, visible: true },
      { id: "layer-vial-body", label: "Glass & Cork Stopper", color: "#3B0764", pathCount: 4, visible: true },
      { id: "layer-elixir", label: "Starlight Fluid", color: "#9333EA", pathCount: 4, visible: true },
      { id: "layer-specular", label: "Specular & Stardust", color: "#F59E0B", pathCount: 3, visible: true },
    ],
    traceSettings: DEFAULT_TRACE_SETTINGS,
    createdAt: 1730000000002,
    updatedAt: 1730000000002,
    storageSource: "template",
    svg: `<svg version="1.1" width="512" height="512" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd">
  <sodipodi:namedview id="namedview-studio" pagecolor="#09090b" bordercolor="#3f3f46" inkscape:pageopacity="0" inkscape:pagecheckerboard="1" inkscape:deskcolor="#09090b" inkscape:document-units="px" showgrid="false" />
  <g inkscape:groupmode="layer" id="layer-vial-shadow" inkscape:label="Drop Shadow">
    <ellipse cx="64" cy="110" rx="34" ry="9" fill="#020617" opacity="0.65" />
  </g>
  <g inkscape:groupmode="layer" id="layer-vial-body" inkscape:label="Glass &amp; Cork Stopper">
    <polygon points="54,36 74,36 71,20 57,20" fill="#B45309" />
    <rect x="51" y="36" width="26" height="6" rx="2" fill="#F59E0B" />
    <path d="M54,42 C54,42 38,60 38,82 C38,102 49,108 64,108 C79,108 90,102 90,82 C90,60 74,42 74,42 Z" fill="#3B0764" fill-opacity="0.35" stroke="#A855F7" stroke-width="1.6" />
    <ellipse cx="64" cy="20" rx="7" ry="2.2" fill="#D97706" />
  </g>
  <g inkscape:groupmode="layer" id="layer-elixir" inkscape:label="Starlight Fluid">
    <path d="M41,79 C45,72 54,70 64,74 C74,78 83,72 87,79 C87,96 79,105 64,105 C49,105 41,96 41,79 Z" fill="#9333EA" />
    <ellipse cx="64" cy="74" rx="21" ry="4.5" fill="#C084FC" opacity="0.85" />
    <circle cx="58" cy="86" r="2.6" fill="#F3E8FF" />
    <circle cx="71" cy="91" r="1.8" fill="#FFFFFF" />
  </g>
  <g inkscape:groupmode="layer" id="layer-specular" inkscape:label="Specular &amp; Stardust">
    <path d="M44,67 C42,76 43,88 47,97" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.85" />
    <polygon points="64,54 65.5,57.5 69,59 65.5,60.5 64,64 62.5,60.5 59,59 62.5,57.5" fill="#FEF08A" />
    <circle cx="78" cy="52" r="1.4" fill="#FDE047" />
  </g>
</svg>`,
  },
  {
    id: "template-minimal-botanica",
    title: "Monoline Botanical Arch",
    prompt: "Editorial flat vector botanical leaf inside an architectural arch frame",
    focusMode: "vector",
    modelId: "template",
    modelName: "Starter Vector Template",
    aspectRatio: "1:1",
    pipeline: "Native Inkscape SVG",
    palette: ["#18181B", "#27272A", "#10B981", "#34D399", "#F4F4F5"],
    stats: { layerCount: 3, pathCount: 9, nodeCount: 44, targetSize: 512, byteSize: 1520 },
    layers: [
      { id: "layer-arch", label: "Architectural Frame", color: "#27272A", pathCount: 2, visible: true },
      { id: "layer-foliage", label: "Botanical Leaves", color: "#10B981", pathCount: 5, visible: true },
      { id: "layer-stems", label: "Linework & Veins", color: "#F4F4F5", pathCount: 2, visible: true },
    ],
    traceSettings: DEFAULT_TRACE_SETTINGS,
    createdAt: 1730000000003,
    updatedAt: 1730000000003,
    storageSource: "template",
    svg: `<svg version="1.1" width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd">
  <sodipodi:namedview id="namedview-studio" pagecolor="#09090b" bordercolor="#3f3f46" inkscape:pageopacity="0" inkscape:pagecheckerboard="1" inkscape:deskcolor="#09090b" inkscape:document-units="px" showgrid="false" />
  <g inkscape:groupmode="layer" id="layer-arch" inkscape:label="Architectural Frame">
    <path d="M116 440 L116 220 C116 142 178 80 256 80 C334 80 396 142 396 220 L396 440 Z" fill="#18181B" stroke="#3F3F46" stroke-width="5" />
    <path d="M144 420 L144 224 C144 162 194 112 256 112 C318 112 368 162 368 224 L368 420 Z" fill="#27272A" />
  </g>
  <g inkscape:groupmode="layer" id="layer-foliage" inkscape:label="Botanical Leaves">
    <path d="M256 154 C294 186 298 242 256 276 C214 242 218 186 256 154 Z" fill="#34D399" />
    <path d="M254 276 C206 250 174 268 168 308 C202 326 238 310 254 276 Z" fill="#10B981" />
    <path d="M258 276 C306 250 338 268 344 308 C310 326 274 310 258 276 Z" fill="#10B981" />
    <path d="M254 336 C214 316 184 332 178 366 C208 380 240 366 254 336 Z" fill="#059669" />
    <path d="M258 336 C298 316 328 332 334 366 C304 380 272 366 258 336 Z" fill="#059669" />
  </g>
  <g inkscape:groupmode="layer" id="layer-stems" inkscape:label="Linework &amp; Veins">
    <line x1="256" y1="196" x2="256" y2="418" stroke="#F4F4F5" stroke-width="4" stroke-linecap="round" />
    <line x1="196" y1="296" x2="256" y2="316" stroke="#F4F4F5" stroke-width="3" stroke-linecap="round" />
  </g>
</svg>`,
  },
];
