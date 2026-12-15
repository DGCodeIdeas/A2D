import { downloadFile, slugifyFilename } from "@/lib/export-utils";
import type { AtlasCell, SpriteAtlasState } from "@/lib/vector-types";

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function removeUniformBorderBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tolerance = 26
) {
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample 4 corners to detect solid non-transparent background color
  const cornerIdx = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ];
  const samples = cornerIdx.filter((i) => data[i + 3] > 235);
  if (samples.length < 3) return; // Already transparent

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  for (const idx of samples) {
    rSum += data[idx];
    gSum += data[idx + 1];
    bSum += data[idx + 2];
  }
  const bgR = rSum / samples.length;
  const bgG = gSum / samples.length;
  const bgB = bSum / samples.length;

  // Edge flood fill to avoid eating interior details matching the backdrop
  const visited = new Uint8Array(w * h);
  const stack: number[] = [];
  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    const i = p * 4;
    if (data[i + 3] < 20) {
      visited[p] = 1;
      stack.push(p);
      return;
    }
    const dist =
      Math.abs(data[i] - bgR) +
      Math.abs(data[i + 1] - bgG) +
      Math.abs(data[i + 2] - bgB);
    if (dist <= tolerance * 3) {
      visited[p] = 1;
      stack.push(p);
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (stack.length > 0) {
    const p = stack.pop()!;
    const i = p * 4;
    data[i + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    pushIfBg(x + 1, y);
    pushIfBg(x - 1, y);
    pushIfBg(x, y + 1);
    pushIfBg(x, y - 1);
  }

  ctx.putImageData(imgData, 0, 0);
}

export function scanCanvasAlphaBBox(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } | undefined {
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = data[(y * w + x) * 4 + 3];
      if (a > 16) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return undefined;
  return {
    x: minX,
    y: minY,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
  };
}

export async function normalizeSingleFrameImage(
  imageUrl: string,
  targetCellSize: number,
  removeSolidBackdrop: boolean = true
): Promise<{
  imageUrl: string;
  bbox?: { x: number; y: number; w: number; h: number };
}> {
  const img = await loadImageElement(imageUrl);
  const canvas = document.createElement("canvas");
  canvas.width = targetCellSize;
  canvas.height = targetCellSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { imageUrl };

  ctx.clearRect(0, 0, targetCellSize, targetCellSize);
  const scale = Math.min(targetCellSize / img.width, targetCellSize / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, (targetCellSize - dw) / 2, (targetCellSize - dh) / 2, dw, dh);

  if (removeSolidBackdrop) {
    removeUniformBorderBackdrop(ctx, targetCellSize, targetCellSize);
  }
  const bbox = scanCanvasAlphaBBox(ctx, targetCellSize, targetCellSize);
  return {
    imageUrl: canvas.toDataURL("image/png"),
    bbox,
  };
}

export async function sliceSheetIntoGridCells(
  sheetUrl: string,
  cols: number,
  rowsCount: number,
  targetCellSize: number,
  removeSolidBackdrop: boolean = true
): Promise<
  Array<{
    row: number;
    col: number;
    imageUrl: string;
    bbox?: { x: number; y: number; w: number; h: number };
  }>
> {
  const img = await loadImageElement(sheetUrl);
  const sw = img.width / cols;
  const sh = img.height / rowsCount;
  const results: Array<{
    row: number;
    col: number;
    imageUrl: string;
    bbox?: { x: number; y: number; w: number; h: number };
  }> = [];

  for (let r = 0; r < rowsCount; r++) {
    for (let c = 0; c < cols; c++) {
      const cellCanvas = document.createElement("canvas");
      cellCanvas.width = targetCellSize;
      cellCanvas.height = targetCellSize;
      const ctx = cellCanvas.getContext("2d");
      if (!ctx) continue;

      ctx.clearRect(0, 0, targetCellSize, targetCellSize);
      ctx.drawImage(
        img,
        c * sw,
        r * sh,
        sw,
        sh,
        0,
        0,
        targetCellSize,
        targetCellSize
      );
      if (removeSolidBackdrop) {
        removeUniformBorderBackdrop(ctx, targetCellSize, targetCellSize);
      }
      const bbox = scanCanvasAlphaBBox(ctx, targetCellSize, targetCellSize);
      results.push({
        row: r,
        col: c,
        imageUrl: cellCanvas.toDataURL("image/png"),
        bbox,
      });
    }
  }
  return results;
}

export async function computeFootBaselineAlignment(
  cells: AtlasCell[],
  cellSize: number,
  marginPx: number = 10
): Promise<AtlasCell[]> {
  const readyCells = cells.filter((c) => c.status === "ready" && c.imageUrl);
  if (readyCells.length === 0) return cells;

  // Ensure every cell has a fresh bbox
  const scanned = await Promise.all(
    cells.map(async (cell) => {
      if (cell.status !== "ready" || !cell.imageUrl) return cell;
      if (cell.bbox) return cell;
      const normalized = await normalizeSingleFrameImage(cell.imageUrl, cellSize, false);
      return { ...cell, bbox: normalized.bbox };
    })
  );

  // Target shared character height = 84% of inner padded height so tall jump peaks & squats stay in bounds
  const usableH = Math.max(24, cellSize - marginPx * 2);
  const medianH = (() => {
    const hs = scanned
      .map((c) => c.bbox?.h || 0)
      .filter((h) => h > 8)
      .sort((a, b) => a - b);
    if (!hs.length) return usableH;
    return hs[Math.floor(hs.length / 2)];
  })();

  const floorY = cellSize - marginPx;

  return scanned.map((cell) => {
    if (!cell.bbox || cell.status !== "ready") return cell;
    const scale = Math.max(
      0.45,
      Math.min(1.65, Number(((usableH * 0.86) / Math.max(16, medianH)).toFixed(3)))
    );
    const scaledW = cell.bbox.w * scale;
    const scaledCenterX = (cell.bbox.x + cell.bbox.w / 2) * scale;
    const scaledBottomY = (cell.bbox.y + cell.bbox.h) * scale;

    // Horizontal center + Foot baseline lock
    const offsetX = Math.round(cellSize / 2 - scaledCenterX);
    const offsetY = Math.round(floorY - scaledBottomY);
    const maxShift = Math.round(cellSize * 0.4);

    return {
      ...cell,
      scale: Number.isFinite(scaledW) ? scale : 1,
      offsetX: Math.max(-maxShift, Math.min(maxShift, offsetX)),
      offsetY: Math.max(-maxShift, Math.min(maxShift, offsetY)),
    };
  });
}

export async function renderCompiledAtlasPng(
  state: SpriteAtlasState
): Promise<{ dataUrl: string; blob: Blob; width: number; height: number }> {
  const width = state.cols * state.cellSize;
  const height = state.rowsCount * state.cellSize;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize 2D atlas packer canvas.");
  }

  if (state.backgroundStyle === "solid-dark") {
    ctx.fillStyle = "#18181B";
    ctx.fillRect(0, 0, width, height);
  } else if (state.backgroundStyle === "solid-light") {
    ctx.fillStyle = "#F4F4F5";
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  for (const cell of state.cells) {
    if (cell.status !== "ready" || !cell.imageUrl) continue;
    try {
      const img = await loadImageElement(cell.imageUrl);
      const cellX = cell.col * state.cellSize;
      const cellY = cell.row * state.cellSize;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cellX, cellY, state.cellSize, state.cellSize);
      ctx.clip();

      const s = cell.scale || 1;
      const dw = state.cellSize * s;
      const dh = state.cellSize * s;
      ctx.drawImage(
        img,
        cellX + cell.offsetX,
        cellY + cell.offsetY,
        dw,
        dh
      );
      ctx.restore();
    } catch {
      // skip failed image cleanly
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Atlas PNG export failed."));
    }, "image/png");
  });

  return {
    dataUrl: canvas.toDataURL("image/png"),
    blob,
    width,
    height,
  };
}

export function generatePhaserTexturePackerJson(
  title: string,
  state: SpriteAtlasState
): string {
  const sheetFilename = `${slugifyFilename(title)}-atlas.png`;
  const width = state.cols * state.cellSize;
  const height = state.rowsCount * state.cellSize;

  const frames = [];
  for (let r = 0; r < state.rowsCount; r++) {
    const rowSpec = state.rowSpecs[r];
    const animSlug = slugifyFilename(rowSpec?.name || `row_${r + 1}`).replace(/-/g, "_");
    for (let c = 0; c < state.cols; c++) {
      const x = c * state.cellSize;
      const y = r * state.cellSize;
      frames.push({
        filename: `${animSlug}_${String(c).padStart(2, "0")}.png`,
        frame: { x, y, w: state.cellSize, h: state.cellSize },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: state.cellSize, h: state.cellSize },
        sourceSize: { w: state.cellSize, h: state.cellSize },
      });
    }
  }

  return JSON.stringify(
    {
      frames,
      meta: {
        app: "Graphite Vector & Sprite Studio",
        version: "1.0",
        image: sheetFilename,
        format: "RGBA8888",
        size: { w: width, h: height },
        scale: "1",
      },
    },
    null,
    2
  );
}

export function generateGodotSpriteFramesTres(
  title: string,
  state: SpriteAtlasState
): string {
  const sheetFilename = `${slugifyFilename(title)}-atlas.png`;
  const totalCells = state.rowsCount * state.cols;
  const loadSteps = totalCells + 2;

  const subResources: string[] = [];
  const animationEntries: string[] = [];

  for (let r = 0; r < state.rowsCount; r++) {
    const rowSpec = state.rowSpecs[r];
    const animName = (rowSpec?.name || `row_${r + 1}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    const frameRefs: string[] = [];

    for (let c = 0; c < state.cols; c++) {
      const subId = `AtlasTexture_${r}_${c}`;
      const x = c * state.cellSize;
      const y = r * state.cellSize;
      subResources.push(
        `[sub_resource type="AtlasTexture" id="${subId}"]\natlas = ExtResource("1_sheet")\nregion = Rect2(${x}, ${y}, ${state.cellSize}, ${state.cellSize})`
      );
      frameRefs.push(`{\n"duration": 1.0,\n"texture": SubResource("${subId}")\n}`);
    }

    animationEntries.push(
      `{\n"frames": [${frameRefs.join(", ")}],\n"loop": ${rowSpec?.loop ? "true" : "false"},\n"name": &"${animName || `anim_${r}`}",\n"speed": ${(rowSpec?.fps || 8).toFixed(1)}\n}`
    );
  }

  return `[gd_resource type="SpriteFrames" load_steps=${loadSteps} format=3]

[ext_resource type="Texture2D" path="res://assets/${sheetFilename}" id="1_sheet"]

${subResources.join("\n\n")}

[resource]
animations = [${animationEntries.join(", ")}]
`;
}

export async function exportCompleteAtlasBundle(
  title: string,
  state: SpriteAtlasState
): Promise<void> {
  const slug = slugifyFilename(title);
  const { blob } = await renderCompiledAtlasPng(state);
  const pngUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = pngUrl;
  a.download = `${slug}-atlas.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(pngUrl);

  downloadFile(
    generatePhaserTexturePackerJson(title, state),
    `${slug}-phaser.json`,
    "application/json;charset=utf-8"
  );
  downloadFile(
    generateGodotSpriteFramesTres(title, state),
    `${slug}-spriteframes.tres`,
    "text/plain;charset=utf-8"
  );
}
