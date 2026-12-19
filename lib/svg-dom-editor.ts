import { sanitizeSvg } from "@/lib/svg-sanitizer";
import type { LayerBlendMode, VectorLayer, VectorStats } from "@/lib/vector-types";

const DRAWABLE_SELECTOR = "path, rect, circle, ellipse, polygon, polyline, line, text";

function parseSvgDoc(svg: string): Document | null {
  if (typeof window === "undefined" || typeof DOMParser === "undefined") return null;
  const clean = sanitizeSvg(svg);
  if (!clean) return null;
  const parser = new DOMParser();
  const doc = parser.parseFromString(clean, "image/svg+xml");
  if (doc.querySelector("parsererror")) return null;
  return doc;
}

function serializeSvgDoc(doc: Document): string {
  const xml = new XMLSerializer().serializeToString(doc.documentElement);
  return sanitizeSvg(xml);
}

function getLayerElements(doc: Document): Element[] {
  const root = doc.documentElement;
  const directGroups = Array.from(root.children).filter(
    (el) => el.tagName.toLowerCase() === "g"
  );
  if (directGroups.length > 0) return directGroups;
  return Array.from(root.querySelectorAll("g[inkscape\\:groupmode='layer'], g[id]"));
}

export function normalizeHexColor(c: string | null | undefined): string {
  if (!c) return "#A1A1AA";
  const t = c.trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(t)) return t;
  if (/^#[0-9A-F]{3}$/.test(t)) {
    return `#${t[1]}${t[1]}${t[2]}${t[2]}${t[3]}${t[3]}`;
  }
  const rgbMatch = t.match(/^RGB\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (rgbMatch) {
    const toHex = (n: string) =>
      Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, "0").toUpperCase();
    return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
  }
  return "#A1A1AA";
}

export function parseViewBox(svg: string): { x: number; y: number; w: number; h: number } {
  const m = svg.match(/viewBox=["']\s*([-\d.]+)\s+([-\d.]+)\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (m) {
    return {
      x: Number(m[1]) || 0,
      y: Number(m[2]) || 0,
      w: Math.max(16, Number(m[3]) || 512),
      h: Math.max(16, Number(m[4]) || 512),
    };
  }
  return { x: 0, y: 0, w: 512, h: 512 };
}

export function createBlankInkscapeSvg(
  width: number = 512,
  height: number = 512,
  backgroundHex?: string
): string {
  const w = Math.max(64, Math.min(2048, Math.round(width)));
  const h = Math.max(64, Math.min(2048, Math.round(height)));
  const bgLayer = backgroundHex
    ? `\n  <g inkscape:groupmode="layer" id="layer-backdrop" inkscape:label="Backdrop">\n    <rect id="el-backdrop-rect" x="0" y="0" width="${w}" height="${h}" fill="${normalizeHexColor(backgroundHex)}" />\n  </g>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <sodipodi:namedview pagecolor="#ffffff" bordercolor="#666666" inkscape:document-units="px" showgrid="false" />${bgLayer}
  <g inkscape:groupmode="layer" id="layer-1" inkscape:label="Layer 1">
  </g>
</svg>`;
}

export function importRawSvgToInkscape(rawSvg: string): string {
  const clean = sanitizeSvg(rawSvg);
  if (!clean) {
    throw new Error("File is not a valid SVG document.");
  }
  const doc = parseSvgDoc(clean);
  if (!doc) {
    throw new Error("Could not parse SVG XML markup.");
  }

  const root = doc.documentElement;
  root.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  root.setAttribute("xmlns:inkscape", "http://www.inkscape.org/namespaces/inkscape");
  root.setAttribute("xmlns:sodipodi", "http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd");

  const vb = parseViewBox(clean);
  if (!root.getAttribute("viewBox")) {
    root.setAttribute("viewBox", `0 0 ${vb.w} ${vb.h}`);
  }
  if (!root.getAttribute("width")) root.setAttribute("width", String(vb.w));
  if (!root.getAttribute("height")) root.setAttribute("height", String(vb.h));

  // Wrap loose top-level drawable elements into an Inkscape layer
  const looseShapes = Array.from(root.children).filter((el) =>
    /^(path|rect|circle|ellipse|polygon|polyline|line|text)$/i.test(el.tagName)
  );
  if (looseShapes.length > 0) {
    const g = doc.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("inkscape:groupmode", "layer");
    g.setAttribute("id", "layer-imported-1");
    g.setAttribute("inkscape:label", "Imported Layer");
    for (const shape of looseShapes) {
      g.appendChild(shape);
    }
    root.appendChild(g);
  }

  // Ensure every group has id + inkscape:groupmode + inkscape:label
  getLayerElements(doc).forEach((g, idx) => {
    if (!g.getAttribute("id")) g.setAttribute("id", `layer-${idx + 1}`);
    g.setAttribute("inkscape:groupmode", "layer");
    if (!g.getAttribute("inkscape:label")) {
      g.setAttribute("inkscape:label", g.getAttribute("id") || `Layer ${idx + 1}`);
    }
  });

  // Assign stable IDs to shapes for selection/editing
  let seq = 1;
  root.querySelectorAll(DRAWABLE_SELECTOR).forEach((el) => {
    if (!el.getAttribute("id")) {
      el.setAttribute("id", `shape-${Date.now().toString(36)}-${seq++}`);
    }
  });

  return serializeSvgDoc(doc);
}

export function ensureElementIds(svg: string): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  let changed = false;
  let seq = 1;
  doc.documentElement.querySelectorAll(DRAWABLE_SELECTOR).forEach((el) => {
    const idx = seq++;
    if (!el.getAttribute("id")) {
      el.setAttribute("id", `el-node-${idx}`);
      changed = true;
    }
  });
  return changed ? serializeSvgDoc(doc) : svg;
}

function parseStyleProp(style: string, prop: string): string | null {
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, "i");
  const m = style.match(re);
  return m ? m[1].trim() : null;
}

function setStyleProp(style: string, prop: string, value: string | null): string {
  const cleaned = style
    .replace(new RegExp(`(?:^|;)\\s*${prop}\\s*:[^;]*`, "gi"), "")
    .replace(/^;+|;+$/g, "")
    .trim();
  if (value === null || value === "") return cleaned;
  return cleaned ? `${cleaned}; ${prop}:${value}` : `${prop}:${value}`;
}

export function inspectSvgClient(svg: string): {
  layers: VectorLayer[];
  palette: string[];
  stats: VectorStats;
} {
  const clean = sanitizeSvg(svg);
  const doc = parseSvgDoc(clean);
  if (!doc) {
    return {
      layers: [],
      palette: [],
      stats: {
        layerCount: 0,
        pathCount: 0,
        nodeCount: 0,
        targetSize: 512,
        targetWidth: 512,
        targetHeight: 512,
        byteSize: clean.length,
      },
    };
  }

  const root = doc.documentElement;
  const groupEls = getLayerElements(doc);
  const layers: VectorLayer[] = [];
  const colorCounts = new Map<string, number>();

  const allShapes = Array.from(root.querySelectorAll(DRAWABLE_SELECTOR));

  for (const el of allShapes) {
    const f = el.getAttribute("fill");
    if (f && f !== "none" && (f.startsWith("#") || f.toLowerCase().startsWith("rgb"))) {
      const hex = normalizeHexColor(f);
      colorCounts.set(hex, (colorCounts.get(hex) || 0) + 1);
    }
  }

  groupEls.forEach((g, idx) => {
    const id = g.getAttribute("id") || `layer-${idx + 1}`;
    const label =
      g.getAttribute("inkscape:label") ||
      g.getAttributeNS("http://www.inkscape.org/namespaces/inkscape", "label") ||
      id;
    const style = g.getAttribute("style") || "";
    const visible = !/display\s*:\s*none/i.test(style);
    const locked =
      g.getAttribute("data-locked") === "true" ||
      g.getAttribute("sodipodi:insensitive") === "true";

    const opacityAttr = g.getAttribute("opacity") || parseStyleProp(style, "opacity");
    const opacity = opacityAttr !== null ? Math.max(0, Math.min(1, Number(opacityAttr))) : 1;
    const blendRaw = (parseStyleProp(style, "mix-blend-mode") || "normal").toLowerCase();
    const blendMode = (
      ["normal", "multiply", "screen", "overlay", "darken", "lighten"].includes(blendRaw)
        ? blendRaw
        : "normal"
    ) as LayerBlendMode;

    const shapes = g.querySelectorAll(DRAWABLE_SELECTOR);
    let topColor = "#A1A1AA";
    let topStroke: string | undefined;
    let topStrokeW = 0;

    const localCounts = new Map<string, number>();
    shapes.forEach((s) => {
      const f = s.getAttribute("fill");
      if (f && f !== "none" && (f.startsWith("#") || f.toLowerCase().startsWith("rgb"))) {
        const hex = normalizeHexColor(f);
        localCounts.set(hex, (localCounts.get(hex) || 0) + 1);
      }
      if (!topStroke) {
        const st = s.getAttribute("stroke");
        if (st && st !== "none") {
          topStroke = normalizeHexColor(st);
          topStrokeW = Number(s.getAttribute("stroke-width")) || 1;
        }
      }
    });
    if (localCounts.size > 0) {
      topColor = [...localCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    }

    layers.push({
      id,
      label,
      color: topColor,
      pathCount: shapes.length,
      visible,
      opacity: Number.isFinite(opacity) ? opacity : 1,
      blendMode,
      locked,
      stroke: topStroke,
      strokeWidth: topStrokeW,
    });
  });

  if (layers.length === 0 && allShapes.length > 0) {
    const top = [...colorCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "#A1A1AA";
    layers.push({
      id: "layer-artwork",
      label: "Vector Artwork",
      color: top,
      pathCount: allShapes.length,
      visible: true,
      opacity: 1,
      blendMode: "normal",
    });
  }

  const vb = parseViewBox(clean);
  const targetSize = Math.round(Math.max(vb.w, vb.h));
  const commands = (clean.match(/[cClLmMsSqQtTaAzZ]/g) || []).length;

  const palette = [...colorCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([hex]) => hex)
    .slice(0, 14);

  return {
    layers,
    palette,
    stats: {
      layerCount: layers.length,
      pathCount: allShapes.length,
      nodeCount: Math.max(commands, allShapes.length * 3),
      targetSize,
      targetWidth: Math.round(vb.w),
      targetHeight: Math.round(vb.h),
      byteSize: new Blob([clean]).size,
    },
  };
}

export function addEmptyLayer(svg: string, label?: string): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const groups = getLayerElements(doc);
  const g = doc.createElementNS("http://www.w3.org/2000/svg", "g");
  const id = `layer-${Date.now().toString(36).slice(-5)}`;
  const nextName = (label || `Layer ${groups.length + 1}`).trim().slice(0, 80);
  g.setAttribute("inkscape:groupmode", "layer");
  g.setAttribute("id", id);
  g.setAttribute("inkscape:label", nextName);
  doc.documentElement.appendChild(g);
  return serializeSvgDoc(doc);
}

export function duplicateLayer(svg: string, layerId: string): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const target = doc.getElementById(layerId);
  if (!target) return svg;

  const clone = target.cloneNode(true) as Element;
  const newId = `${layerId}-copy-${Date.now().toString(36).slice(-4)}`;
  const oldLabel =
    target.getAttribute("inkscape:label") ||
    target.getAttributeNS("http://www.inkscape.org/namespaces/inkscape", "label") ||
    layerId;
  clone.setAttribute("id", newId);
  clone.setAttribute("inkscape:label", `${oldLabel} Copy`.slice(0, 80));

  let seq = 1;
  clone.querySelectorAll(DRAWABLE_SELECTOR).forEach((el) => {
    el.setAttribute("id", `${newId}-el-${seq++}`);
  });

  if (target.nextSibling && target.parentNode) {
    target.parentNode.insertBefore(clone, target.nextSibling);
  } else {
    target.parentNode?.appendChild(clone);
  }
  return serializeSvgDoc(doc);
}

export function toggleLayerVisibility(svg: string, layerId: string): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const g = doc.getElementById(layerId);
  if (!g) return svg;

  const currentStyle = g.getAttribute("style") || "";
  const isHidden = /display\s*:\s*none/i.test(currentStyle);
  g.setAttribute("style", setStyleProp(currentStyle, "display", isHidden ? "inline" : "none"));
  return serializeSvgDoc(doc);
}

export function toggleLayerLock(svg: string, layerId: string): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const g = doc.getElementById(layerId);
  if (!g) return svg;
  const locked =
    g.getAttribute("data-locked") === "true" ||
    g.getAttribute("sodipodi:insensitive") === "true";
  if (locked) {
    g.removeAttribute("data-locked");
    g.removeAttribute("sodipodi:insensitive");
  } else {
    g.setAttribute("data-locked", "true");
    g.setAttribute("sodipodi:insensitive", "true");
  }
  return serializeSvgDoc(doc);
}

export function setLayerOpacity(svg: string, layerId: string, opacity: number): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const g = doc.getElementById(layerId);
  if (!g) return svg;
  const clamped = Math.max(0, Math.min(1, Number(opacity.toFixed(2))));
  g.setAttribute("opacity", String(clamped));
  return serializeSvgDoc(doc);
}

export function setLayerBlendMode(svg: string, layerId: string, blendMode: LayerBlendMode): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const g = doc.getElementById(layerId);
  if (!g) return svg;
  const style = g.getAttribute("style") || "";
  g.setAttribute(
    "style",
    setStyleProp(style, "mix-blend-mode", blendMode === "normal" ? null : blendMode)
  );
  return serializeSvgDoc(doc);
}

export function setLayerStroke(
  svg: string,
  layerId: string,
  strokeHex: string,
  strokeWidth: number
): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const g = doc.getElementById(layerId);
  if (!g) return svg;
  const shapes = g.querySelectorAll(DRAWABLE_SELECTOR);
  const w = Math.max(0, Math.min(40, strokeWidth));
  shapes.forEach((s) => {
    if (w <= 0) {
      s.setAttribute("stroke", "none");
      s.removeAttribute("stroke-width");
    } else {
      s.setAttribute("stroke", normalizeHexColor(strokeHex));
      s.setAttribute("stroke-width", String(w));
      s.setAttribute("stroke-linejoin", "round");
      s.setAttribute("stroke-linecap", "round");
    }
  });
  return serializeSvgDoc(doc);
}

export function renameLayerLabel(svg: string, layerId: string, newLabel: string): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const g = doc.getElementById(layerId);
  if (!g) return svg;

  const trimmed = newLabel.trim().slice(0, 80);
  if (!trimmed) return svg;

  g.setAttribute("inkscape:label", trimmed);
  return serializeSvgDoc(doc);
}

export function moveLayerOrder(svg: string, layerId: string, direction: "up" | "down"): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const groups = getLayerElements(doc);
  const idx = groups.findIndex((el) => el.getAttribute("id") === layerId);
  if (idx === -1) return svg;

  const el = groups[idx];
  const parent = el.parentNode;
  if (!parent) return svg;

  if (direction === "up" && idx < groups.length - 1) {
    const nextSibling = groups[idx + 1];
    parent.insertBefore(nextSibling, el);
  } else if (direction === "down" && idx > 0) {
    const prevSibling = groups[idx - 1];
    parent.insertBefore(el, prevSibling);
  }
  return serializeSvgDoc(doc);
}

export function moveLayerToEdge(svg: string, layerId: string, edge: "front" | "back"): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const groups = getLayerElements(doc);
  const el = groups.find((g) => g.getAttribute("id") === layerId);
  if (!el || !el.parentNode) return svg;
  if (edge === "front") {
    el.parentNode.appendChild(el);
  } else if (groups[0] && groups[0] !== el) {
    el.parentNode.insertBefore(el, groups[0]);
  }
  return serializeSvgDoc(doc);
}

export function recolorLayerFills(svg: string, layerId: string, newHex: string): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const g = doc.getElementById(layerId);
  if (!g) return svg;

  const hex = normalizeHexColor(newHex);
  const shapes = g.querySelectorAll(DRAWABLE_SELECTOR);
  shapes.forEach((s) => {
    const f = s.getAttribute("fill");
    if (f !== "none") {
      s.setAttribute("fill", hex);
    }
  });
  if (g.getAttribute("fill") && g.getAttribute("fill") !== "none") {
    g.setAttribute("fill", hex);
  }
  return serializeSvgDoc(doc);
}

export function replaceGlobalColor(svg: string, oldHex: string, newHex: string): string {
  const clean = sanitizeSvg(svg);
  const from = normalizeHexColor(oldHex);
  const to = normalizeHexColor(newHex);
  const re = new RegExp(from.replace("#", "#"), "gi");
  return clean.replace(re, to);
}

export function mergeLayerDown(svg: string, layerId: string): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const groups = getLayerElements(doc);
  const idx = groups.findIndex((el) => el.getAttribute("id") === layerId);
  if (idx <= 0) return svg;

  const upper = groups[idx];
  const lower = groups[idx - 1];
  while (upper.firstChild) {
    lower.appendChild(upper.firstChild);
  }
  upper.parentNode?.removeChild(upper);
  return serializeSvgDoc(doc);
}

export function flattenVisibleLayers(svg: string): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const groups = getLayerElements(doc);
  const visible = groups.filter(
    (g) => !/display\s*:\s*none/i.test(g.getAttribute("style") || "")
  );
  if (visible.length <= 1) return svg;
  const base = visible[0];
  for (let i = 1; i < visible.length; i++) {
    const g = visible[i];
    while (g.firstChild) {
      base.appendChild(g.firstChild);
    }
    g.parentNode?.removeChild(g);
  }
  base.setAttribute("inkscape:label", "Flattened Layer");
  return serializeSvgDoc(doc);
}

export function deleteLayer(svg: string, layerId: string): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const groups = getLayerElements(doc);
  if (groups.length <= 1) return svg;
  const target = doc.getElementById(layerId);
  if (!target) return svg;
  target.parentNode?.removeChild(target);
  return serializeSvgDoc(doc);
}

// ---------- Element Selection, Drawing, Transform, Clipboard ----------

export function appendDrawnElement(
  svg: string,
  targetLayerId: string | null,
  elementMarkup: string
): { nextSvg: string; addedId: string } {
  const doc = parseSvgDoc(ensureElementIds(svg));
  if (!doc) return { nextSvg: svg, addedId: "" };

  const temp = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${elementMarkup}</svg>`,
    "image/svg+xml"
  );
  const newNode = temp.documentElement.firstElementChild;
  if (!newNode) return { nextSvg: svg, addedId: "" };

  const imported = doc.importNode(newNode, true) as Element;
  const addedId =
    imported.getAttribute("id") ||
    `draw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  imported.setAttribute("id", addedId);

  const groups = getLayerElements(doc);
  let targetGroup: Element | null = targetLayerId ? doc.getElementById(targetLayerId) : null;
  if (!targetGroup || targetGroup.getAttribute("data-locked") === "true") {
    targetGroup =
      groups.find((g) => g.getAttribute("data-locked") !== "true") ||
      groups[groups.length - 1] ||
      null;
  }

  if (targetGroup) {
    targetGroup.appendChild(imported);
  } else {
    const g = doc.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("inkscape:groupmode", "layer");
    g.setAttribute("id", "layer-1");
    g.setAttribute("inkscape:label", "Layer 1");
    g.appendChild(imported);
    doc.documentElement.appendChild(g);
  }

  return { nextSvg: serializeSvgDoc(doc), addedId };
}

export function deleteElementsByIds(svg: string, ids: string[]): string {
  if (!ids.length) return svg;
  const doc = parseSvgDoc(ensureElementIds(svg));
  if (!doc) return svg;
  for (const id of ids) {
    const el = doc.getElementById(id);
    if (el && el.tagName.toLowerCase() !== "svg") {
      el.parentNode?.removeChild(el);
    }
  }
  return serializeSvgDoc(doc);
}

export function extractElementsMarkup(svg: string, ids: string[]): string[] {
  const doc = parseSvgDoc(ensureElementIds(svg));
  if (!doc) return [];
  const ser = new XMLSerializer();
  const out: string[] = [];
  for (const id of ids) {
    const el = doc.getElementById(id);
    if (el) out.push(ser.serializeToString(el));
  }
  return out;
}

export function pasteElementsMarkup(
  svg: string,
  markups: string[],
  targetLayerId: string | null,
  offsetPx: number = 18
): { nextSvg: string; pastedIds: string[] } {
  if (!markups.length) return { nextSvg: svg, pastedIds: [] };
  let current = svg;
  const pastedIds: string[] = [];
  for (const markup of markups) {
    const { nextSvg, addedId } = appendDrawnElement(current, targetLayerId, markup);
    if (addedId) {
      current = applyElementDeltaTransform(nextSvg, addedId, { dx: offsetPx, dy: offsetPx });
      pastedIds.push(addedId);
    }
  }
  return { nextSvg: current, pastedIds };
}

export function findElementsBySimilarFill(svg: string, fillHex: string): string[] {
  const doc = parseSvgDoc(ensureElementIds(svg));
  if (!doc) return [];
  const target = normalizeHexColor(fillHex);
  const out: string[] = [];
  doc.documentElement.querySelectorAll(DRAWABLE_SELECTOR).forEach((el) => {
    const f = el.getAttribute("fill");
    if (f && f !== "none" && normalizeHexColor(f) === target) {
      const id = el.getAttribute("id");
      if (id) out.push(id);
    }
  });
  return out;
}

export function findAllElementIds(svg: string): string[] {
  const doc = parseSvgDoc(ensureElementIds(svg));
  if (!doc) return [];
  const out: string[] = [];
  doc.documentElement.querySelectorAll(DRAWABLE_SELECTOR).forEach((el) => {
    const id = el.getAttribute("id");
    if (id) out.push(id);
  });
  return out;
}

export function setElementStyle(
  svg: string,
  elementIds: string[],
  patch: {
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
  }
): string {
  if (!elementIds.length) return svg;
  const doc = parseSvgDoc(ensureElementIds(svg));
  if (!doc) return svg;
  for (const id of elementIds) {
    const el = doc.getElementById(id);
    if (!el) continue;
    if (patch.fill !== undefined) {
      el.setAttribute("fill", patch.fill === "none" ? "none" : normalizeHexColor(patch.fill));
    }
    if (patch.stroke !== undefined) {
      el.setAttribute(
        "stroke",
        patch.stroke === "none" ? "none" : normalizeHexColor(patch.stroke)
      );
    }
    if (patch.strokeWidth !== undefined) {
      el.setAttribute("stroke-width", String(Math.max(0, Math.min(60, patch.strokeWidth))));
    }
    if (patch.opacity !== undefined) {
      el.setAttribute("opacity", String(Math.max(0, Math.min(1, patch.opacity))));
    }
  }
  return serializeSvgDoc(doc);
}

export function getElementInspectInfo(
  svg: string,
  elementId: string
): {
  id: string;
  tagName: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
} | null {
  const doc = parseSvgDoc(ensureElementIds(svg));
  if (!doc) return null;
  const el = doc.getElementById(elementId);
  if (!el) return null;
  const f = el.getAttribute("fill");
  const st = el.getAttribute("stroke");
  return {
    id: elementId,
    tagName: el.tagName.toLowerCase(),
    fill: !f || f === "none" ? "none" : normalizeHexColor(f),
    stroke: !st || st === "none" ? "none" : normalizeHexColor(st),
    strokeWidth: Number(el.getAttribute("stroke-width")) || 0,
    opacity: el.getAttribute("opacity") !== null ? Number(el.getAttribute("opacity")) : 1,
  };
}

interface TransformComponents {
  tx: number;
  ty: number;
  rot: number;
  rcx: number;
  rcy: number;
  sx: number;
  sy: number;
}

function parseTransformAttr(raw: string | null): TransformComponents {
  const res: TransformComponents = { tx: 0, ty: 0, rot: 0, rcx: 0, rcy: 0, sx: 1, sy: 1 };
  if (!raw) return res;
  const tMatch = raw.match(/translate\(\s*([-\d.]+)(?:[\s,]+([-\d.]+))?\s*\)/i);
  if (tMatch) {
    res.tx = Number(tMatch[1]) || 0;
    res.ty = Number(tMatch[2]) || 0;
  }
  const rMatch = raw.match(
    /rotate\(\s*([-\d.]+)(?:[\s,]+([-\d.]+)[\s,]+([-\d.]+))?\s*\)/i
  );
  if (rMatch) {
    res.rot = Number(rMatch[1]) || 0;
    res.rcx = Number(rMatch[2]) || 0;
    res.rcy = Number(rMatch[3]) || 0;
  }
  const sMatch = raw.match(/scale\(\s*([-\d.]+)(?:[\s,]+([-\d.]+))?\s*\)/i);
  if (sMatch) {
    res.sx = Number(sMatch[1]) || 1;
    res.sy = sMatch[2] !== undefined ? Number(sMatch[2]) || 1 : res.sx;
  }
  return res;
}

function formatTransformAttr(t: TransformComponents): string {
  const parts: string[] = [];
  if (Math.abs(t.tx) > 0.01 || Math.abs(t.ty) > 0.01) {
    parts.push(`translate(${t.tx.toFixed(2)} ${t.ty.toFixed(2)})`);
  }
  if (Math.abs(t.rot) > 0.01) {
    parts.push(`rotate(${t.rot.toFixed(2)} ${t.rcx.toFixed(2)} ${t.rcy.toFixed(2)})`);
  }
  if (Math.abs(t.sx - 1) > 0.005 || Math.abs(t.sy - 1) > 0.005) {
    parts.push(`scale(${t.sx.toFixed(3)} ${t.sy.toFixed(3)})`);
  }
  return parts.join(" ");
}

export function applyElementDeltaTransform(
  svg: string,
  elementId: string,
  delta: {
    dx?: number;
    dy?: number;
    scaleFactorX?: number;
    scaleFactorY?: number;
    rotateDeltaDeg?: number;
    pivotX?: number;
    pivotY?: number;
  }
): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const el = doc.getElementById(elementId);
  if (!el) return svg;

  const cur = parseTransformAttr(el.getAttribute("transform"));
  cur.tx += delta.dx || 0;
  cur.ty += delta.dy || 0;
  if (delta.rotateDeltaDeg) {
    cur.rot = (cur.rot + delta.rotateDeltaDeg) % 360;
    if (delta.pivotX !== undefined && delta.pivotY !== undefined) {
      cur.rcx = delta.pivotX;
      cur.rcy = delta.pivotY;
    }
  }
  if (delta.scaleFactorX) {
    cur.sx = Math.max(-8, Math.min(8, cur.sx * delta.scaleFactorX));
  }
  if (delta.scaleFactorY) {
    cur.sy = Math.max(-8, Math.min(8, cur.sy * delta.scaleFactorY));
  }

  const nextAttr = formatTransformAttr(cur);
  if (nextAttr) {
    el.setAttribute("transform", nextAttr);
  } else {
    el.removeAttribute("transform");
  }
  return serializeSvgDoc(doc);
}

export function flipElement(
  svg: string,
  elementId: string,
  axis: "horizontal" | "vertical",
  centerX: number,
  centerY: number
): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const el = doc.getElementById(elementId);
  if (!el) return svg;
  const prev = el.getAttribute("transform") || "";
  const flipStr =
    axis === "horizontal"
      ? `translate(${(centerX * 2).toFixed(1)} 0) scale(-1 1)`
      : `translate(0 ${(centerY * 2).toFixed(1)}) scale(1 -1)`;
  el.setAttribute("transform", `${flipStr} ${prev}`.trim());
  return serializeSvgDoc(doc);
}

export function moveElementZOrder(
  svg: string,
  elementId: string,
  dir: "forward" | "backward"
): string {
  const doc = parseSvgDoc(ensureElementIds(svg));
  if (!doc) return svg;
  const el = doc.getElementById(elementId);
  if (!el || !el.parentNode) return svg;
  if (dir === "forward" && el.nextElementSibling) {
    el.parentNode.insertBefore(el.nextElementSibling, el);
  } else if (dir === "backward" && el.previousElementSibling) {
    el.parentNode.insertBefore(el, el.previousElementSibling);
  }
  return serializeSvgDoc(doc);
}

// ---------- Whole-Canvas Image / Geometry Operations ----------

export function flipSvgCanvas(svg: string, axis: "horizontal" | "vertical"): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const vb = parseViewBox(svg);
  const groups = getLayerElements(doc);
  const transformPrefix =
    axis === "horizontal"
      ? `translate(${(vb.x * 2 + vb.w).toFixed(2)} 0) scale(-1 1)`
      : `translate(0 ${(vb.y * 2 + vb.h).toFixed(2)}) scale(1 -1)`;

  groups.forEach((g) => {
    const prev = g.getAttribute("transform") || "";
    g.setAttribute("transform", `${transformPrefix} ${prev}`.trim());
  });
  return serializeSvgDoc(doc);
}

export function rotateSvgCanvas(svg: string, deg: 90 | -90 | 180): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const root = doc.documentElement;
  const vb = parseViewBox(svg);
  const cx = vb.x + vb.w / 2;
  const cy = vb.y + vb.h / 2;
  const groups = getLayerElements(doc);

  if (deg === 180) {
    groups.forEach((g) => {
      const prev = g.getAttribute("transform") || "";
      g.setAttribute("transform", `rotate(180 ${cx.toFixed(2)} ${cy.toFixed(2)}) ${prev}`.trim());
    });
  } else {
    const newW = vb.h;
    const newH = vb.w;
    const ncx = newW / 2;
    const ncy = newH / 2;
    const tx = ncx - cx;
    const ty = ncy - cy;
    groups.forEach((g) => {
      const prev = g.getAttribute("transform") || "";
      g.setAttribute(
        "transform",
        `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) rotate(${deg} ${cx.toFixed(2)} ${cy.toFixed(2)}) ${prev}`.trim()
      );
    });
    root.setAttribute("viewBox", `0 0 ${newW} ${newH}`);
    root.setAttribute("width", String(newW));
    root.setAttribute("height", String(newH));
  }

  return serializeSvgDoc(doc);
}

export function resizeCanvasViewBox(
  svg: string,
  newWidth: number,
  newHeight: number,
  anchorCenter: boolean = true
): string {
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const root = doc.documentElement;
  const vb = parseViewBox(svg);
  const w = Math.max(64, Math.min(2048, Math.round(newWidth)));
  const h = Math.max(64, Math.min(2048, Math.round(newHeight)));

  if (anchorCenter) {
    const dx = (w - vb.w) / 2 - vb.x;
    const dy = (h - vb.h) / 2 - vb.y;
    if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
      getLayerElements(doc).forEach((g) => {
        const prev = g.getAttribute("transform") || "";
        g.setAttribute("transform", `translate(${dx.toFixed(2)} ${dy.toFixed(2)}) ${prev}`.trim());
      });
    }
  }

  root.setAttribute("viewBox", `0 0 ${w} ${h}`);
  root.setAttribute("width", String(w));
  root.setAttribute("height", String(h));
  return serializeSvgDoc(doc);
}

export function trimCanvasToBounds(
  svg: string,
  bbox: { x: number; y: number; width: number; height: number },
  padding: number = 16
): string {
  if (bbox.width <= 1 || bbox.height <= 1) return svg;
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const root = doc.documentElement;

  const newW = Math.max(32, Math.ceil(bbox.width + padding * 2));
  const newH = Math.max(32, Math.ceil(bbox.height + padding * 2));
  const dx = padding - bbox.x;
  const dy = padding - bbox.y;

  getLayerElements(doc).forEach((g) => {
    const prev = g.getAttribute("transform") || "";
    g.setAttribute("transform", `translate(${dx.toFixed(2)} ${dy.toFixed(2)}) ${prev}`.trim());
  });

  root.setAttribute("viewBox", `0 0 ${newW} ${newH}`);
  root.setAttribute("width", String(newW));
  root.setAttribute("height", String(newH));
  return serializeSvgDoc(doc);
}

export function centerArtworkInViewBox(
  svg: string,
  bbox: { x: number; y: number; width: number; height: number }
): string {
  if (bbox.width <= 1 || bbox.height <= 1) return svg;
  const doc = parseSvgDoc(svg);
  if (!doc) return svg;
  const vb = parseViewBox(svg);
  const dx = vb.x + vb.w / 2 - (bbox.x + bbox.width / 2);
  const dy = vb.y + vb.h / 2 - (bbox.y + bbox.height / 2);
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return svg;

  getLayerElements(doc).forEach((g) => {
    const prev = g.getAttribute("transform") || "";
    g.setAttribute("transform", `translate(${dx.toFixed(2)} ${dy.toFixed(2)}) ${prev}`.trim());
  });
  return serializeSvgDoc(doc);
}

// ---------- Color / Tone Recolor Adjustments ----------

function hexToRgb(hex: string): [number, number, number] {
  const n = normalizeHexColor(hex).slice(1);
  return [
    parseInt(n.slice(0, 2), 16),
    parseInt(n.slice(2, 4), 16),
    parseInt(n.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`.toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s * 100, l * 100];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  if (sn === 0) {
    const v = ln * 255;
    return [v, v, v];
  }
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    hue2rgb(hn + 1 / 3) * 255,
    hue2rgb(hn) * 255,
    hue2rgb(hn - 1 / 3) * 255,
  ];
}

export function adjustSvgColors(
  svg: string,
  opts: {
    hueShift?: number;
    saturationDelta?: number;
    lightnessDelta?: number;
    invert?: boolean;
    grayscale?: boolean;
  }
): string {
  const clean = sanitizeSvg(svg);
  return clean.replace(/#[0-9A-Fa-f]{6}\b/g, (match) => {
    let [r, g, b] = hexToRgb(match);
    if (opts.invert) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }
    if (opts.grayscale) {
      const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      r = lum;
      g = lum;
      b = lum;
    }
    const [h, s, l] = rgbToHsl(r, g, b);
    const [nr, ng, nb] = hslToRgb(
      h + (opts.hueShift || 0),
      s + (opts.saturationDelta || 0),
      l + (opts.lightnessDelta || 0)
    );
    return rgbToHex(nr, ng, nb);
  });
}
