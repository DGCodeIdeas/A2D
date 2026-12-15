import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";
import * as vtracer from "@visioncortex/vtracer";
import { optimize as svgoOptimize } from "svgo";
import { sanitizeSvg, toPlainWebSvg } from "@/lib/svg-sanitizer";
import {
  DEFAULT_TRACE_SETTINGS,
  type TraceSettings,
  type VectorLayer,
  type VectorStats,
} from "@/lib/vector-types";

export interface VectorizeOptions {
  targetSize?: number;
  title?: string;
  traceSettings?: Partial<TraceSettings>;
}

export interface VectorizeResult {
  inkscapeSvg: string;
  plainSvg: string;
  palette: string[];
  stats: VectorStats;
  layers: VectorLayer[];
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function normalizeHex(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(clean)) return clean;
  if (/^#[0-9A-F]{3}$/.test(clean)) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }
  return "#71717A";
}

function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex);
  return [
    parseInt(h.slice(1, 3), 16) || 0,
    parseInt(h.slice(3, 5), 16) || 0,
    parseInt(h.slice(5, 7), 16) || 0,
  ];
}

function rgbDistance(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function describeHexColor(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const d = max - min;

  if (d < 0.08) {
    if (l < 0.14) return "Deep Ink";
    if (l < 0.35) return "Charcoal";
    if (l < 0.65) return "Slate Gray";
    if (l < 0.88) return "Soft Silver";
    return "Pure Light";
  }

  let h = 0;
  if (max === r / 255) h = ((g - b) / 255 / d) % 6;
  else if (max === g / 255) h = (b - r) / 255 / d + 2;
  else h = (r - g) / 255 / d + 4;
  h = Math.round(h * 60);
  if (h < 0) h += 360;

  const prefix = l < 0.32 ? "Deep " : l > 0.72 ? "Pale " : "";
  if (h < 18 || h >= 342) return `${prefix}Crimson`;
  if (h < 42) return `${prefix}Amber`;
  if (h < 68) return `${prefix}Gold`;
  if (h < 155) return `${prefix}Emerald`;
  if (h < 195) return `${prefix}Cyan`;
  if (h < 245) return `${prefix}Cobalt`;
  if (h < 292) return `${prefix}Lavender`;
  return `${prefix}Rose`;
}

function clusterPaletteColors(
  paths: Array<{ d: string; fill: string }>,
  maxColors: number
): Map<string, string> {
  const freq = new Map<string, number>();
  for (const p of paths) {
    freq.set(p.fill, (freq.get(p.fill) || 0) + Math.max(1, Math.min(20, p.d.length / 40)));
  }

  const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  const anchors: string[] = [];

  for (const [hex] of sorted) {
    if (anchors.length >= maxColors) break;
    const rgb = hexToRgb(hex);
    const tooClose = anchors.some((a) => rgbDistance(rgb, hexToRgb(a)) < 22);
    if (!tooClose || anchors.length < Math.min(4, maxColors)) {
      anchors.push(hex);
    }
  }

  if (anchors.length === 0 && sorted.length > 0) {
    anchors.push(sorted[0][0]);
  }

  const map = new Map<string, string>();
  for (const [hex] of sorted) {
    if (anchors.includes(hex)) {
      map.set(hex, hex);
      continue;
    }
    const rgb = hexToRgb(hex);
    let best = anchors[0];
    let bestDist = Infinity;
    for (const a of anchors) {
      const dist = rgbDistance(rgb, hexToRgb(a));
      if (dist < bestDist) {
        bestDist = dist;
        best = a;
      }
    }
    map.set(hex, best);
  }
  return map;
}

function optimizeWithLayerPreservation(svg: string, precision: number): string {
  try {
    const res = svgoOptimize(svg, {
      multipass: true,
      plugins: [
        {
          name: "preset-default",
          params: {
            overrides: {
              cleanupIds: false,
              collapseGroups: false,
              removeHiddenElems: false,
              removeUnknownsAndDefaults: false,
              removeEditorsNSData: false,
              removeUselessDefs: false,
              mergePaths: {
                force: false,
                floatPrecision: precision,
              },
              convertPathData: {
                floatPrecision: precision,
              },
              cleanupNumericValues: {
                floatPrecision: precision,
              },
            },
          },
        },
      ],
    });
    return res.data || svg;
  } catch {
    return svg;
  }
}

export function extractInkscapeLayersAndStats(svg: string): {
  layers: VectorLayer[];
  palette: string[];
  stats: VectorStats;
} {
  const sanitized = sanitizeSvg(svg);
  const layers: VectorLayer[] = [];
  const paletteCounts = new Map<string, number>();

  // Extract fills globally
  const fillMatches = sanitized.matchAll(/\bfill\s*=\s*["'](#[0-9a-fA-F]{3,6})["']/gi);
  for (const m of fillMatches) {
    const hex = normalizeHex(m[1]);
    paletteCounts.set(hex, (paletteCounts.get(hex) || 0) + 1);
  }

  // Extract <g ...> top-level / Inkscape layers
  const layerGroupRe = /<g\b([^>]*)>([\s\S]*?)<\/g>/gi;
  let gMatch: RegExpExecArray | null;
  let layerIndex = 1;
  while ((gMatch = layerGroupRe.exec(sanitized)) !== null) {
    const attrs = gMatch[1];
    const inner = gMatch[2];
    const isInkscapeLayer =
      /inkscape:groupmode\s*=\s*["']layer["']/i.test(attrs) ||
      /\bid\s*=\s*["'][^"']+["']/i.test(attrs);
    if (!isInkscapeLayer) continue;

    const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
    const labelMatch = attrs.match(/inkscape:label\s*=\s*["']([^"']+)["']/i);
    const hidden = /display\s*:\s*none/i.test(attrs);
    const innerPaths = (inner.match(/<(?:path|rect|circle|ellipse|polygon|polyline|line)\b/gi) || []).length;
    if (innerPaths === 0) continue;

    const firstFill = inner.match(/\bfill\s*=\s*["'](#[0-9a-fA-F]{3,6})["']/i);
    layers.push({
      id: idMatch ? idMatch[1] : `layer-${layerIndex}`,
      label: labelMatch ? labelMatch[1] : idMatch ? idMatch[1] : `Layer ${layerIndex}`,
      color: firstFill ? normalizeHex(firstFill[1]) : "#A1A1AA",
      pathCount: innerPaths,
      visible: !hidden,
    });
    layerIndex++;
  }

  const allShapes = (sanitized.match(/<(?:path|rect|circle|ellipse|polygon|polyline|line)\b/gi) || []).length;
  const commands = (sanitized.match(/[cClLmMsSqQtTaAzZ]/g) || []).length;
  const vbMatch = sanitized.match(/viewBox\s*=\s*["']0\s+0\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)["']/i);
  const targetSize = vbMatch ? Math.round(Math.max(Number(vbMatch[1]), Number(vbMatch[2]))) || 512 : 512;

  if (layers.length === 0 && allShapes > 0) {
    const topFill = [...paletteCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "#A1A1AA";
    layers.push({
      id: "layer-artwork",
      label: "Vector Artwork",
      color: topFill,
      pathCount: allShapes,
      visible: true,
    });
  }

  const palette = [...paletteCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([hex]) => hex)
    .slice(0, 12);

  return {
    layers,
    palette,
    stats: {
      layerCount: layers.length,
      pathCount: allShapes,
      nodeCount: Math.max(commands, allShapes * 3),
      targetSize,
      byteSize: Buffer.byteLength(sanitized, "utf8"),
    },
  };
}

/**
 * Ensures any direct-synthesized SVG (from Gemini / OpenRouter / Nano Banana 3)
 * includes Inkscape/Sodipodi namespaces, viewBox, SVGO optimization, and clean layer metadata.
 */
export function finalizeDirectSvgToInkscape(
  rawSvg: string,
  title: string = "Vector Project",
  svgoPrecision: number = 2
): VectorizeResult {
  let cleaned = sanitizeSvg(rawSvg);
  if (!cleaned) {
    throw new Error("Generated SVG output was empty or invalid.");
  }

  // Inject Inkscape/Sodipodi namespaces if missing
  if (!/xmlns:inkscape=/i.test(cleaned)) {
    cleaned = cleaned.replace(
      /<svg\b/i,
      '<svg xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"'
    );
  }

  // Wrap bare root paths inside an Inkscape layer if no <g> layers exist
  if (!/<g\b/i.test(cleaned)) {
    cleaned = cleaned
      .replace(/(<svg\b[^>]*>)/i, `$1\n  <g inkscape:groupmode="layer" id="layer-main" inkscape:label="${escapeXml(title)}">`)
      .replace(/<\/svg>/i, "  </g>\n</svg>");
  } else {
    // Ensure top-level <g id="..."> groups get inkscape:groupmode="layer" if none exist
    if (!/inkscape:groupmode\s*=\s*["']layer["']/i.test(cleaned)) {
      let idx = 1;
      cleaned = cleaned.replace(/<g\b([^>]*)>/gi, (_m, attrs: string) => {
        const hasLabel = /inkscape:label=/i.test(attrs);
        const idM = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
        const label = idM ? idM[1] : `Layer ${idx++}`;
        const labelAttr = hasLabel ? "" : ` inkscape:label="${escapeXml(label)}"`;
        return `<g inkscape:groupmode="layer"${labelAttr}${attrs}>`;
      });
    }
  }

  // Inject namedview if missing
  if (!/<sodipodi:namedview/i.test(cleaned)) {
    cleaned = cleaned.replace(
      /(<svg\b[^>]*>)/i,
      `$1\n  <sodipodi:namedview id="namedview-studio" pagecolor="#09090b" bordercolor="#3f3f46" inkscape:pageopacity="0" inkscape:pagecheckerboard="1" inkscape:deskcolor="#09090b" inkscape:document-units="px" showgrid="false" />`
    );
  }

  const optimized = optimizeWithLayerPreservation(cleaned, svgoPrecision);
  const inkscapeSvg = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n${optimized}`;
  const plainSvg = toPlainWebSvg(optimized);
  const extracted = extractInkscapeLayersAndStats(optimized);

  return {
    inkscapeSvg,
    plainSvg,
    palette: extracted.palette,
    stats: {
      ...extracted.stats,
      byteSize: Buffer.byteLength(inkscapeSvg, "utf8"),
    },
    layers: extracted.layers,
  };
}

function parseRgbString(str: string): [number, number, number] | null {
  const m = str.match(/srgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  const hex = str.match(/#([0-9a-fA-F]{6})/);
  if (hex) return hexToRgb(`#${hex[1]}`);
  return null;
}

export function vectorizeImageToInkscape(
  imageBuffer: Buffer,
  options: VectorizeOptions = {}
): VectorizeResult {
  const settings: TraceSettings = {
    ...DEFAULT_TRACE_SETTINGS,
    ...(options.traceSettings || {}),
  };

  const targetSize = Math.max(64, Math.min(1024, Number(options.targetSize) || 512));
  const title = options.title || "Inkscape Vector Asset";

  const tmpDir = os.tmpdir();
  const runId = `vec_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const inputPath = path.join(tmpDir, `${runId}_in.png`);
  const prepPath = path.join(tmpDir, `${runId}_prep.png`);

  try {
    fs.writeFileSync(inputPath, imageBuffer);

    let imgW = targetSize;
    let imgH = targetSize;
    let isOpaque = true;

    // Inspect original dimensions & alpha without cropping aspect ratio
    try {
      const info = execFileSync(
        "identify",
        ["-format", "%w %h %[opaque]", inputPath],
        { timeout: 5000 }
      )
        .toString("utf8")
        .trim()
        .split(/\s+/);
      if (info.length >= 2) {
        imgW = parseInt(info[0], 10) || targetSize;
        imgH = parseInt(info[1], 10) || targetSize;
        isOpaque = info[2]?.toLowerCase() !== "false";
      }
    } catch {
      // Fallback to default square
    }

    // Resize preserving exact aspect ratio (longest side = targetSize)
    try {
      const convertArgs: string[] = [
        inputPath,
        "-auto-orient",
        "-resize",
        `${targetSize}x${targetSize}`,
      ];

      if (settings.removeBackground && isOpaque) {
        // Sample the 4 corners after scaling to avoid floodfilling inside foreground subjects
        execFileSync("convert", [...convertArgs, prepPath], { timeout: 8000 });
        const dims = execFileSync("identify", ["-format", "%w %h", prepPath], { timeout: 4000 })
          .toString("utf8")
          .trim()
          .split(/\s+/);
        const w = Math.max(2, parseInt(dims[0], 10) || targetSize);
        const h = Math.max(2, parseInt(dims[1], 10) || targetSize);

        const cornerOutput = execFileSync(
          "convert",
          [
            prepPath,
            "-format",
            `%[pixel:p{0,0}]|%[pixel:p{${w - 1},0}]|%[pixel:p{0,${h - 1}}]|%[pixel:p{${w - 1},${h - 1}}]`,
            "info:",
          ],
          { timeout: 4000 }
        )
          .toString("utf8")
          .trim();

        const corners = cornerOutput.split("|").map(parseRgbString);
        const validCorners = corners.filter((c): c is [number, number, number] => c !== null);

        if (validCorners.length >= 2) {
          const ref = validCorners[0];
          const uniformIndices: number[] = [];
          corners.forEach((c, idx) => {
            if (c && rgbDistance(c, ref) <= 42) {
              uniformIndices.push(idx);
            }
          });

          // Only floodfill if at least 2 corners share a uniform backdrop tone
          if (uniformIndices.length >= 2) {
            const pts: Array<[number, number]> = [
              [0, 0],
              [w - 1, 0],
              [0, h - 1],
              [w - 1, h - 1],
            ];
            const floodArgs: string[] = [prepPath, "-alpha", "set", "-fuzz", "7%", "-fill", "none"];
            for (const idx of uniformIndices) {
              const [cx, cy] = pts[idx];
              floodArgs.push("-draw", `color ${cx},${cy} floodfill`);
            }
            floodArgs.push(prepPath);
            execFileSync("convert", floodArgs, { timeout: 8000 });
          }
        }
      } else {
        execFileSync("convert", [...convertArgs, prepPath], { timeout: 8000 });
      }
    } catch {
      fs.copyFileSync(inputPath, prepPath);
    }

    const cleanBuffer = fs.readFileSync(prepPath);
    const layerDiff = Math.max(8, Math.round(128 / Math.max(4, settings.numColors)));

    const vtracerSvg = vtracer.convertBuffer(cleanBuffer, {
      preset: "poster",
      mode: "spline",
      clustering: "color-cluster",
      hierarchical: settings.mode,
      filterSpeckle: Math.max(0, Math.min(24, settings.filterSpeckle)),
      colorPrecision: Math.max(2, Math.min(8, settings.colorPrecision)),
      layerDifference: layerDiff,
      cornerThreshold: Math.max(10, Math.min(140, settings.cornerThreshold)),
      simplify: Math.max(0.2, Math.min(3, settings.spliceThreshold / 40)),
      pathPrecision: Math.max(1, Math.min(3, settings.svgoPrecision)),
    });

    const widthMatch = vtracerSvg.match(/width="(\d+)"/);
    const heightMatch = vtracerSvg.match(/height="(\d+)"/);
    const docWidth = widthMatch ? parseInt(widthMatch[1], 10) : imgW;
    const docHeight = heightMatch ? parseInt(heightMatch[1], 10) : imgH;

    // Parse all generated paths preserving exact painter's draw order
    const pathRegex = /<path\s+d="([^"]+)"\s+fill="([^"]+)"(?:\s+transform="([^"]*)")?\s*\/>/g;
    let match: RegExpExecArray | null;
    const rawPaths: Array<{ d: string; fill: string; transform?: string }> = [];

    while ((match = pathRegex.exec(vtracerSvg)) !== null) {
      rawPaths.push({
        d: match[1],
        fill: normalizeHex(match[2]),
        transform: match[3] || undefined,
      });
    }

    if (rawPaths.length === 0) {
      throw new Error("Vectorizer produced zero paths from the input image.");
    }

    // Check whether path 0 is an accidental full-canvas background rectangle
    let bgPath: { d: string; fill: string; transform?: string } | null = null;
    let fgPaths = rawPaths;
    const first = rawPaths[0];
    if (
      rawPaths.length > 1 &&
      first &&
      !first.transform &&
      first.d.length < 180 &&
      (first.d.includes("0,0") || first.d.includes("0 0")) &&
      (first.d.includes(`${docWidth}`) || first.d.includes(`${docHeight}`))
    ) {
      bgPath = first;
      fgPaths = rawPaths.slice(1);
    }

    // Cluster colors cleanly to requested numColors
    const colorMap = clusterPaletteColors(fgPaths, settings.numColors);
    const clusteredPaths = fgPaths.map((p) => ({
      ...p,
      fill: colorMap.get(p.fill) || p.fill,
    }));

    let layersXml = "";
    const layerInfos: VectorLayer[] = [];

    if (bgPath && !settings.removeBackground) {
      layersXml += `
  <g inkscape:groupmode="layer" id="layer-background" inkscape:label="${escapeXml(`Backdrop (${bgPath.fill})`)}">
    <path d="${bgPath.d}" fill="${bgPath.fill}"${bgPath.transform ? ` transform="${bgPath.transform}"` : ""} />
  </g>`;
      layerInfos.push({
        id: "layer-background",
        label: `Backdrop (${bgPath.fill})`,
        color: bgPath.fill,
        pathCount: 1,
        visible: true,
      });
    }

    if (settings.mode === "cutout") {
      // Non-overlapping shapes: 1 Inkscape Layer per quantized color cluster!
      const grouped = new Map<string, typeof clusteredPaths>();
      for (const p of clusteredPaths) {
        const list = grouped.get(p.fill) || [];
        list.push(p);
        grouped.set(p.fill, list);
      }

      // Order layers largest total path data first (background-most to fine foreground accents)
      const orderedClusters = [...grouped.entries()].sort((a, b) => {
        const lenA = a[1].reduce((acc, item) => acc + item.d.length, 0);
        const lenB = b[1].reduce((acc, item) => acc + item.d.length, 0);
        return lenB - lenA;
      });

      orderedClusters.forEach(([hex, groupPaths], idx) => {
        const layerId = `layer-color-${idx + 1}`;
        const label = `${describeHexColor(hex)} (${hex})`;
        const innerXml = groupPaths
          .map(
            (p) =>
              `    <path d="${p.d}" fill="${p.fill}"${p.transform ? ` transform="${p.transform}"` : ""} />`
          )
          .join("\n");

        layersXml += `
  <g inkscape:groupmode="layer" id="${layerId}" inkscape:label="${escapeXml(label)}">
${innerXml}
  </g>`;

        layerInfos.push({
          id: layerId,
          label,
          color: hex,
          pathCount: groupPaths.length,
          visible: true,
        });
      });
    } else {
      // Stacked mode: Preserve painter's draw order strictly so outlines & fine features never draw behind fills!
      const bandCount = Math.min(5, Math.max(1, Math.ceil(clusteredPaths.length / 25)));
      const bandNames = [
        "Base Silhouettes",
        "Primary Fills",
        "Midground Forms",
        "Shading & Accents",
        "Fine Detail & Outlines",
      ];
      const chunkSize = Math.ceil(clusteredPaths.length / bandCount);

      for (let b = 0; b < bandCount; b++) {
        const slice = clusteredPaths.slice(b * chunkSize, (b + 1) * chunkSize);
        if (slice.length === 0) continue;

        const colorCounts = new Map<string, number>();
        for (const p of slice) {
          colorCounts.set(p.fill, (colorCounts.get(p.fill) || 0) + 1);
        }
        const topHex = [...colorCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || slice[0].fill;
        const layerId = `layer-z-${b + 1}`;
        const label = bandCount === 1 ? "Vector Artwork" : bandNames[b] || `Z-Layer ${b + 1}`;
        const innerXml = slice
          .map(
            (p) =>
              `    <path d="${p.d}" fill="${p.fill}"${p.transform ? ` transform="${p.transform}"` : ""} />`
          )
          .join("\n");

        layersXml += `
  <g inkscape:groupmode="layer" id="${layerId}" inkscape:label="${escapeXml(label)}">
${innerXml}
  </g>`;

        layerInfos.push({
          id: layerId,
          label,
          color: topHex,
          pathCount: slice.length,
          visible: true,
        });
      }
    }

    const rawInkscapeSvg = `<svg
   version="1.1"
   width="${docWidth}"
   height="${docHeight}"
   viewBox="0 0 ${docWidth} ${docHeight}"
   id="inkscape-studio-root"
   sodipodi:docname="${escapeXml(title)}.svg"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns="http://www.w3.org/2000/svg">
  <defs id="defs-studio" />
  <sodipodi:namedview
     id="namedview-studio"
     pagecolor="#09090b"
     bordercolor="#3f3f46"
     borderopacity="1.0"
     inkscape:pageopacity="0"
     inkscape:pagecheckerboard="1"
     inkscape:deskcolor="#09090b"
     inkscape:document-units="px"
     showgrid="false" />
${layersXml}
</svg>`;

    const optimizedBody = optimizeWithLayerPreservation(rawInkscapeSvg, settings.svgoPrecision);
    const inkscapeSvg = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n${optimizedBody}`;
    const plainSvg = toPlainWebSvg(optimizedBody);

    const extracted = extractInkscapeLayersAndStats(optimizedBody);

    return {
      inkscapeSvg,
      plainSvg,
      palette: extracted.palette,
      stats: {
        ...extracted.stats,
        layerCount: layerInfos.length,
        targetSize: Math.max(docWidth, docHeight),
        byteSize: Buffer.byteLength(inkscapeSvg, "utf8"),
      },
      layers: layerInfos,
    };
  } finally {
    for (const f of [inputPath, prepPath]) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore cleanup error
      }
    }
  }
}
