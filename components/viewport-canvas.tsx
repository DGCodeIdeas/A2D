"use client";

import React, { useMemo, useState, useRef, useEffect } from "react";
import {
  MousePointer,
  PenTool,
  Square,
  Circle,
  Minus,
  Triangle,
  Type,
  PaintBucket,
  Pipette,
  Eraser,
  Hand,
  RotateCw,
} from "lucide-react";
import { sanitizeSvg } from "@/lib/svg-sanitizer";
import {
  appendDrawnElement,
  applyElementDeltaTransform,
  deleteElementsByIds,
  ensureElementIds,
  normalizeHexColor,
  parseViewBox,
  setElementStyle,
} from "@/lib/svg-dom-editor";
import type { CanvasTool, StudioProject, ToolDrawOptions } from "@/lib/vector-types";

export type CanvasViewMode = "vector" | "split" | "source";

interface ViewportCanvasProps {
  project: StudioProject;
  viewMode: CanvasViewMode;
  zoom: number;
  onChangeZoom: (next: number) => void;
  showGrid: boolean;
  showRulers: boolean;
  snapToGrid: boolean;
  activeTool: CanvasTool;
  onChangeTool: (tool: CanvasTool) => void;
  toolOptions: ToolDrawOptions;
  onChangeToolOptions: (opts: ToolDrawOptions) => void;
  selectedElementIds: string[];
  onChangeSelection: (ids: string[]) => void;
  activeLayerId: string | null;
  onUpdateSvg: (nextSvg: string, recordUndo?: boolean) => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMoveZ: (dir: "forward" | "backward") => void;
  onSelectSimilarColor: () => void;
  isProcessing: boolean;
  processingLabel: string;
  svgContainerRef: React.RefObject<HTMLDivElement | null>;
}

const TOOL_BUTTONS: Array<{ id: CanvasTool; label: string; shortcut: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { id: "select", label: "Select & Transform", shortcut: "V", Icon: MousePointer },
  { id: "pen", label: "Freehand Pen", shortcut: "P", Icon: PenTool },
  { id: "rect", label: "Rectangle", shortcut: "R", Icon: Square },
  { id: "round-rect", label: "Rounded Rect", shortcut: "U", Icon: Square },
  { id: "ellipse", label: "Ellipse / Circle", shortcut: "O", Icon: Circle },
  { id: "line", label: "Line", shortcut: "L", Icon: Minus },
  { id: "polygon", label: "Triangle / Poly", shortcut: "Y", Icon: Triangle },
  { id: "text", label: "Text", shortcut: "T", Icon: Type },
  { id: "bucket", label: "Paint Bucket Fill", shortcut: "G", Icon: PaintBucket },
  { id: "eyedropper", label: "Eyedropper", shortcut: "I", Icon: Pipette },
  { id: "eraser", label: "Erase Shape", shortcut: "E", Icon: Eraser },
  { id: "pan", label: "Hand Pan", shortcut: "H", Icon: Hand },
];

export function ViewportCanvas({
  project,
  viewMode,
  zoom,
  onChangeZoom,
  showGrid,
  showRulers,
  snapToGrid,
  activeTool,
  onChangeTool,
  toolOptions,
  onChangeToolOptions,
  selectedElementIds,
  onChangeSelection,
  activeLayerId,
  onUpdateSvg,
  onCut,
  onCopy,
  onPaste,
  onDuplicate,
  onDelete,
  onMoveZ,
  onSelectSimilarColor,
  isProcessing,
  processingLabel,
  svgContainerRef,
}: ViewportCanvasProps) {
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [splitPercent, setSplitPercent] = useState(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

  // Interactive Drawing / Transforming state
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
  const [drawCurrent, setDrawCurrent] = useState<{ x: number; y: number } | null>(null);
  const [penPoints, setPenPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [textDraft, setTextDraft] = useState<{ x: number; y: number; value: string } | null>(null);

  // Selection Bounding Box in SVG coordinates
  const [selBBox, setSelBBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [dragMode, setDragMode] = useState<"none" | "move" | "scale" | "rotate">("none");
  const [snapGuide, setSnapGuide] = useState<{ cx: boolean; cy: boolean }>({ cx: false, cy: false });
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragOrigin = useRef({
    clientX: 0,
    clientY: 0,
    startPanX: 0,
    startPanY: 0,
    svgX: 0,
    svgY: 0,
    initialSvgSnapshot: "",
  });

  const safeSvg = useMemo(() => sanitizeSvg(ensureElementIds(project.svg)), [project.svg]);
  const vb = useMemo(() => parseViewBox(safeSvg), [safeSvg]);
  const hasSource = Boolean(project.sourceImageUrl);
  const effectiveMode: CanvasViewMode =
    viewMode !== "vector" && !hasSource ? "vector" : viewMode;

  // Compute live selection bounding box from DOM whenever selection or SVG updates
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      if (!selectedElementIds.length || !svgContainerRef.current) {
        setSelBBox(null);
        return;
      }
      const svgEl = svgContainerRef.current.querySelector("svg");
      if (!svgEl) {
        setSelBBox(null);
        return;
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let found = false;
      for (const id of selectedElementIds) {
        const node = svgEl.getElementById(id) as SVGGraphicsElement | null;
        if (node && typeof node.getBBox === "function") {
          try {
            const b = node.getBBox();
            if (b.width > 0 || b.height > 0) {
              minX = Math.min(minX, b.x);
              minY = Math.min(minY, b.y);
              maxX = Math.max(maxX, b.x + b.width);
              maxY = Math.max(maxY, b.y + b.height);
              found = true;
            }
          } catch {
            // ignore non-rendered hidden node
          }
        }
      }
      if (found) {
        setSelBBox({
          x: minX,
          y: minY,
          w: Math.max(4, maxX - minX),
          h: Math.max(4, maxY - minY),
        });
      } else {
        setSelBBox(null);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [selectedElementIds, safeSvg, svgContainerRef]);

  // Convert pointer coordinates accurately into SVG viewBox coordinates
  const clientToSvgPoint = (clientX: number, clientY: number): { x: number; y: number } => {
    const svgEl = svgContainerRef.current?.querySelector("svg");
    if (!svgEl) return { x: vb.w / 2, y: vb.h / 2 };
    const ctm = svgEl.getScreenCTM();
    if (!ctm) return { x: vb.w / 2, y: vb.h / 2 };
    const pt = svgEl.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const mapped = pt.matrixTransform(ctm.inverse());
    const snap = (v: number) => (snapToGrid ? Math.round(v / 8) * 8 : Number(v.toFixed(1)));
    return { x: snap(mapped.x), y: snap(mapped.y) };
  };

  const findTargetDrawableId = (target: EventTarget | null): string | null => {
    let el = target as Element | null;
    while (el && el.tagName?.toLowerCase() !== "svg") {
      const tag = el.tagName?.toLowerCase();
      if (
        ["path", "rect", "circle", "ellipse", "polygon", "polyline", "line", "text"].includes(tag)
      ) {
        return el.getAttribute("id");
      }
      el = el.parentElement;
    }
    return null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      onChangeZoom(Math.min(4, Math.max(0.25, Number((zoom * factor).toFixed(2)))));
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    setContextMenu(null);
    if (isDraggingSplit || e.button === 2) return;

    // Middle mouse button or Hand tool always pans
    if (e.button === 1 || activeTool === "pan" || effectiveMode === "source") {
      setIsPanning(true);
      dragOrigin.current = {
        ...dragOrigin.current,
        clientX: e.clientX,
        clientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      };
      return;
    }

    if (e.button !== 0 || effectiveMode === "split") return;

    const pt = clientToSvgPoint(e.clientX, e.clientY);
    const hitId = findTargetDrawableId(e.target);

    if (activeTool === "eyedropper") {
      if (hitId) {
        const svgEl = svgContainerRef.current?.querySelector("svg");
        const node = svgEl?.getElementById(hitId);
        const fill = node?.getAttribute("fill");
        const stroke = node?.getAttribute("stroke");
        onChangeToolOptions({
          ...toolOptions,
          fill: fill && fill !== "none" ? normalizeHexColor(fill) : toolOptions.fill,
          stroke: stroke && stroke !== "none" ? normalizeHexColor(stroke) : toolOptions.stroke,
        });
      }
      return;
    }

    if (activeTool === "bucket") {
      if (hitId) {
        const nextSvg = setElementStyle(safeSvg, [hitId], { fill: toolOptions.fill });
        onUpdateSvg(nextSvg, true);
      }
      return;
    }

    if (activeTool === "eraser") {
      if (hitId) {
        const nextSvg = deleteElementsByIds(safeSvg, [hitId]);
        onChangeSelection(selectedElementIds.filter((id) => id !== hitId));
        onUpdateSvg(nextSvg, true);
      }
      return;
    }

    if (activeTool === "text") {
      setTextDraft({ x: pt.x, y: pt.y, value: "" });
      return;
    }

    if (activeTool === "select") {
      if (hitId) {
        const nextSel = e.shiftKey
          ? selectedElementIds.includes(hitId)
            ? selectedElementIds.filter((id) => id !== hitId)
            : [...selectedElementIds, hitId]
          : [hitId];
        onChangeSelection(nextSel);
        setDragMode("move");
        dragOrigin.current = {
          ...dragOrigin.current,
          clientX: e.clientX,
          clientY: e.clientY,
          svgX: pt.x,
          svgY: pt.y,
          initialSvgSnapshot: safeSvg,
        };
      } else {
        onChangeSelection([]);
      }
      return;
    }

    // Drawing tools: Pen, Rect, Round-Rect, Ellipse, Line, Polygon
    setDrawStart(pt);
    setDrawCurrent(pt);
    if (activeTool === "pen") {
      setPenPoints([pt]);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (isDraggingSplit && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.max(5, Math.min(95, pct)));
      return;
    }

    if (isPanning) {
      setPan({
        x: dragOrigin.current.startPanX + (e.clientX - dragOrigin.current.clientX),
        y: dragOrigin.current.startPanY + (e.clientY - dragOrigin.current.clientY),
      });
      return;
    }

    const pt = clientToSvgPoint(e.clientX, e.clientY);

    if (dragMode !== "none" && selectedElementIds.length > 0 && dragOrigin.current.initialSvgSnapshot) {
      const dx = pt.x - dragOrigin.current.svgX;
      const dy = pt.y - dragOrigin.current.svgY;
      let updated = dragOrigin.current.initialSvgSnapshot;

      if (dragMode === "move") {
        // Optional center snap hint
        if (selBBox) {
          const movedCx = selBBox.x + selBBox.w / 2 + dx;
          const movedCy = selBBox.y + selBBox.h / 2 + dy;
          setSnapGuide({
            cx: Math.abs(movedCx - vb.w / 2) < 6,
            cy: Math.abs(movedCy - vb.h / 2) < 6,
          });
        }
        for (const id of selectedElementIds) {
          updated = applyElementDeltaTransform(updated, id, { dx, dy });
        }
        onUpdateSvg(updated, false);
      } else if (dragMode === "scale" && selBBox) {
        const factor = Math.max(0.2, Math.min(4, 1 + dx / Math.max(30, selBBox.w)));
        for (const id of selectedElementIds) {
          updated = applyElementDeltaTransform(updated, id, {
            scaleFactorX: factor,
            scaleFactorY: factor,
          });
        }
        onUpdateSvg(updated, false);
      } else if (dragMode === "rotate" && selBBox) {
        const angleDelta = dx * 0.8;
        for (const id of selectedElementIds) {
          updated = applyElementDeltaTransform(updated, id, {
            rotateDeltaDeg: angleDelta,
            pivotX: selBBox.x + selBBox.w / 2,
            pivotY: selBBox.y + selBBox.h / 2,
          });
        }
        onUpdateSvg(updated, false);
      }
      return;
    }

    if (drawStart) {
      setDrawCurrent(pt);
      if (activeTool === "pen") {
        setPenPoints((prev) => {
          const last = prev[prev.length - 1];
          if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 3) {
            return [...prev, pt];
          }
          return prev;
        });
      }
    }
  };

  const handlePointerUp = () => {
    setIsPanning(false);
    setIsDraggingSplit(false);
    setSnapGuide({ cx: false, cy: false });

    if (dragMode !== "none") {
      setDragMode("none");
      // Push finalized state onto undo stack cleanly
      onUpdateSvg(project.svg, true);
      return;
    }

    if (drawStart && drawCurrent) {
      const minX = Math.min(drawStart.x, drawCurrent.x);
      const minY = Math.min(drawStart.y, drawCurrent.y);
      const w = Math.max(4, Math.abs(drawCurrent.x - drawStart.x));
      const h = Math.max(4, Math.abs(drawCurrent.y - drawStart.y));
      const strokeAttr =
        toolOptions.strokeWidth > 0
          ? `stroke="${toolOptions.stroke}" stroke-width="${toolOptions.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"`
          : `stroke="none"`;

      let markup = "";
      if (activeTool === "pen" && penPoints.length >= 2) {
        const d = penPoints
          .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(" ");
        markup = `<path d="${d}" fill="none" stroke="${toolOptions.stroke || toolOptions.fill}" stroke-width="${Math.max(2, toolOptions.strokeWidth)}" stroke-linecap="round" stroke-linejoin="round" opacity="${toolOptions.opacity}" />`;
      } else if (activeTool === "rect") {
        markup = `<rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${toolOptions.fill}" ${strokeAttr} opacity="${toolOptions.opacity}" />`;
      } else if (activeTool === "round-rect") {
        const rx = Math.min(w / 2, h / 2, toolOptions.cornerRadius);
        markup = `<rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${toolOptions.fill}" ${strokeAttr} opacity="${toolOptions.opacity}" />`;
      } else if (activeTool === "ellipse") {
        const cx = minX + w / 2;
        const cy = minY + h / 2;
        markup = `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${(h / 2).toFixed(1)}" fill="${toolOptions.fill}" ${strokeAttr} opacity="${toolOptions.opacity}" />`;
      } else if (activeTool === "line") {
        markup = `<line x1="${drawStart.x.toFixed(1)}" y1="${drawStart.y.toFixed(1)}" x2="${drawCurrent.x.toFixed(1)}" y2="${drawCurrent.y.toFixed(1)}" stroke="${toolOptions.stroke || toolOptions.fill}" stroke-width="${Math.max(2, toolOptions.strokeWidth)}" stroke-linecap="round" opacity="${toolOptions.opacity}" />`;
      } else if (activeTool === "polygon") {
        const topX = minX + w / 2;
        const pts = `${topX.toFixed(1)},${minY.toFixed(1)} ${(minX + w).toFixed(1)},${(minY + h).toFixed(1)} ${minX.toFixed(1)},${(minY + h).toFixed(1)}`;
        markup = `<polygon points="${pts}" fill="${toolOptions.fill}" ${strokeAttr} opacity="${toolOptions.opacity}" />`;
      }

      if (markup) {
        const { nextSvg, addedId } = appendDrawnElement(safeSvg, activeLayerId, markup);
        onUpdateSvg(nextSvg, true);
        if (addedId) onChangeSelection([addedId]);
      }
    }

    setDrawStart(null);
    setDrawCurrent(null);
    setPenPoints([]);
  };

  const commitTextNode = () => {
    if (!textDraft) return;
    const text = textDraft.value.trim();
    if (text) {
      const escaped = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      const markup = `<text x="${textDraft.x.toFixed(1)}" y="${textDraft.y.toFixed(1)}" fill="${toolOptions.fill}" font-size="${toolOptions.fontSize}" font-family="Plus Jakarta Sans, sans-serif" font-weight="600" opacity="${toolOptions.opacity}">${escaped}</text>`;
      const { nextSvg, addedId } = appendDrawnElement(safeSvg, activeLayerId, markup);
      onUpdateSvg(nextSvg, true);
      if (addedId) onChangeSelection([addedId]);
    }
    setTextDraft(null);
  };

  const kbLabel = ((project.stats?.byteSize || safeSvg.length) / 1024).toFixed(1);

  return (
    <div className="relative flex-1 h-full flex overflow-hidden select-none">
      {/* Left 40px Photoshop / Inkscape Canvas Tool Dock */}
      {effectiveMode === "vector" && (
        <div className="w-10 shrink-0 bg-[#111214] border-r border-white/[0.08] py-2 flex flex-col items-center gap-1 overflow-y-auto z-20">
          {TOOL_BUTTONS.map(({ id, label, shortcut, Icon }) => {
            const active = activeTool === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTool(id)}
                title={`${label} (${shortcut})`}
                className={`w-7 h-7 rounded flex items-center justify-center transition-colors cursor-pointer ${
                  active
                    ? "bg-zinc-100 text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>
      )}

      {/* Main Stage Area */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onContextMenu={(e) => {
          e.preventDefault();
          const rect = containerRef.current?.getBoundingClientRect();
          if (rect) {
            setContextMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top });
          }
        }}
        className={`relative flex-1 h-full overflow-hidden flex items-center justify-center ${
          showGrid ? "canvas-checkerboard" : "bg-[#09090B]"
        } ${
          isPanning || activeTool === "pan"
            ? "cursor-grab"
            : activeTool === "select"
            ? "cursor-default"
            : "cursor-crosshair"
        }`}
      >
        {/* Optional Subtle SVG Coordinate Rulers */}
        {showRulers && effectiveMode === "vector" && (
          <>
            <div className="absolute top-0 left-4 right-0 h-4 bg-[#111214]/90 border-b border-white/[0.08] flex items-center justify-between px-4 font-mono text-[9px] tabular-nums text-zinc-500 pointer-events-none z-10">
              <span>0</span>
              <span>{Math.round(vb.w * 0.25)}</span>
              <span>{Math.round(vb.w * 0.5)}</span>
              <span>{Math.round(vb.w * 0.75)}</span>
              <span>{Math.round(vb.w)} px</span>
            </div>
            <div className="absolute top-4 bottom-0 left-0 w-4 bg-[#111214]/90 border-r border-white/[0.08] flex flex-col items-center justify-between py-4 font-mono text-[9px] tabular-nums text-zinc-500 pointer-events-none z-10">
              <span>0</span>
              <span>{Math.round(vb.h * 0.5)}</span>
              <span>{Math.round(vb.h)}</span>
            </div>
          </>
        )}

        {/* Artwork Stage */}
        <div
          className="relative flex items-center justify-center transition-transform duration-75 ease-out"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          }}
        >
          <div
            className="relative flex items-center justify-center border border-white/[0.06]"
            style={{
              width: "min(62vw, 520px)",
              height: `calc(min(62vw, 520px) * ${(vb.h / vb.w).toFixed(3)})`,
              maxHeight: "68vh",
            }}
          >
            {/* Vector Layer */}
            {(effectiveMode === "vector" || effectiveMode === "split") && (
              <div
                ref={svgContainerRef}
                className="w-full h-full flex items-center justify-center [&_svg]:w-full [&_svg]:h-full"
                dangerouslySetInnerHTML={{ __html: safeSvg }}
              />
            )}

            {/* Live Drawing & Selection Overlay SVG mapped 1:1 to exact viewBox */}
            {effectiveMode === "vector" && (
              <svg
                viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
                className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
              >
                {/* Alignment Center Snap Guides */}
                {snapGuide.cx && (
                  <line x1={vb.w / 2} y1={0} x2={vb.w / 2} y2={vb.h} stroke="#38BDF8" strokeWidth={1.2} strokeDasharray="4 4" />
                )}
                {snapGuide.cy && (
                  <line x1={0} y1={vb.h / 2} x2={vb.w} y2={vb.h / 2} stroke="#38BDF8" strokeWidth={1.2} strokeDasharray="4 4" />
                )}

                {/* Rubber-band ghost preview while drawing */}
                {drawStart && drawCurrent && activeTool === "rect" && (
                  <rect
                    x={Math.min(drawStart.x, drawCurrent.x)}
                    y={Math.min(drawStart.y, drawCurrent.y)}
                    width={Math.abs(drawCurrent.x - drawStart.x)}
                    height={Math.abs(drawCurrent.y - drawStart.y)}
                    fill={toolOptions.fill}
                    fillOpacity={0.35}
                    stroke="#38BDF8"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                  />
                )}
                {drawStart && drawCurrent && activeTool === "round-rect" && (
                  <rect
                    x={Math.min(drawStart.x, drawCurrent.x)}
                    y={Math.min(drawStart.y, drawCurrent.y)}
                    width={Math.abs(drawCurrent.x - drawStart.x)}
                    height={Math.abs(drawCurrent.y - drawStart.y)}
                    rx={toolOptions.cornerRadius}
                    fill={toolOptions.fill}
                    fillOpacity={0.35}
                    stroke="#38BDF8"
                    strokeWidth={1.5}
                  />
                )}
                {drawStart && drawCurrent && activeTool === "ellipse" && (
                  <ellipse
                    cx={(drawStart.x + drawCurrent.x) / 2}
                    cy={(drawStart.y + drawCurrent.y) / 2}
                    rx={Math.abs(drawCurrent.x - drawStart.x) / 2}
                    ry={Math.abs(drawCurrent.y - drawStart.y) / 2}
                    fill={toolOptions.fill}
                    fillOpacity={0.35}
                    stroke="#38BDF8"
                    strokeWidth={1.5}
                  />
                )}
                {drawStart && drawCurrent && activeTool === "line" && (
                  <line
                    x1={drawStart.x}
                    y1={drawStart.y}
                    x2={drawCurrent.x}
                    y2={drawCurrent.y}
                    stroke="#38BDF8"
                    strokeWidth={Math.max(2, toolOptions.strokeWidth)}
                  />
                )}
                {drawStart && drawCurrent && activeTool === "pen" && penPoints.length >= 2 && (
                  <path
                    d={penPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ")}
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth={Math.max(2, toolOptions.strokeWidth)}
                  />
                )}

                {/* Selection Bounding Box & Interactive Scale/Rotate Handles */}
                {selBBox && (
                  <g className="pointer-events-auto">
                    <rect
                      x={selBBox.x}
                      y={selBBox.y}
                      width={selBBox.w}
                      height={selBBox.h}
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth={Math.max(1.2, vb.w / 340)}
                      strokeDasharray="4 3"
                    />
                    {/* Rotate Handle Top */}
                    <line
                      x1={selBBox.x + selBBox.w / 2}
                      y1={selBBox.y}
                      x2={selBBox.x + selBBox.w / 2}
                      y2={selBBox.y - vb.h * 0.045}
                      stroke="#38BDF8"
                      strokeWidth={1.2}
                    />
                    <circle
                      cx={selBBox.x + selBBox.w / 2}
                      cy={selBBox.y - vb.h * 0.045}
                      r={Math.max(5, vb.w / 95)}
                      fill="#111214"
                      stroke="#38BDF8"
                      strokeWidth={1.5}
                      className="cursor-grab"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const pt = clientToSvgPoint(e.clientX, e.clientY);
                        setDragMode("rotate");
                        dragOrigin.current = {
                          ...dragOrigin.current,
                          clientX: e.clientX,
                          clientY: e.clientY,
                          svgX: pt.x,
                          svgY: pt.y,
                          initialSvgSnapshot: safeSvg,
                        };
                      }}
                    />
                    {/* Bottom-Right Uniform Scale Handle */}
                    <rect
                      x={selBBox.x + selBBox.w - Math.max(4, vb.w / 100)}
                      y={selBBox.y + selBBox.h - Math.max(4, vb.w / 100)}
                      width={Math.max(8, vb.w / 50)}
                      height={Math.max(8, vb.w / 50)}
                      fill="#FAFAFA"
                      stroke="#38BDF8"
                      strokeWidth={1.4}
                      className="cursor-nwse-resize"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const pt = clientToSvgPoint(e.clientX, e.clientY);
                        setDragMode("scale");
                        dragOrigin.current = {
                          ...dragOrigin.current,
                          clientX: e.clientX,
                          clientY: e.clientY,
                          svgX: pt.x,
                          svgY: pt.y,
                          initialSvgSnapshot: safeSvg,
                        };
                      }}
                    />
                  </g>
                )}
              </svg>
            )}

            {/* Source Raster Layer */}
            {effectiveMode === "source" && project.sourceImageUrl && (
              <img
                src={project.sourceImageUrl}
                alt={project.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain pointer-events-none"
              />
            )}

            {/* Split Wipe Raster Overlay */}
            {effectiveMode === "split" && project.sourceImageUrl && (
              <div
                className="absolute inset-0 overflow-hidden pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
              >
                <img
                  src={project.sourceImageUrl}
                  alt={`${project.title} source`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
            )}
          </div>
        </div>

        {/* Inline SVG Text Entry Prompt */}
        {textDraft && (
          <div className="absolute top-12 left-1/2 -translate-x-1/2 z-40 bg-[#18181B] border border-white/20 rounded-md p-2 flex items-center gap-2 shadow-xl">
            <input
              type="text"
              autoFocus
              value={textDraft.value}
              onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitTextNode();
                if (e.key === "Escape") setTextDraft(null);
              }}
              placeholder="Enter SVG text..."
              className="bg-[#09090B] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100 focus:outline-none w-48"
            />
            <button
              type="button"
              onClick={commitTextNode}
              className="px-2.5 py-1 rounded bg-zinc-100 text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              Add
            </button>
          </div>
        )}

        {/* Right-Click Canvas Context Menu */}
        {contextMenu && (
          <div
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute z-50 w-48 bg-[#18181B] border border-white/[0.12] rounded-lg shadow-2xl py-1 text-xs"
          >
            <ContextBtn label="Cut" shortcut="Ctrl+X" disabled={!selectedElementIds.length} onClick={() => { setContextMenu(null); onCut(); }} />
            <ContextBtn label="Copy" shortcut="Ctrl+C" disabled={!selectedElementIds.length} onClick={() => { setContextMenu(null); onCopy(); }} />
            <ContextBtn label="Paste" shortcut="Ctrl+V" onClick={() => { setContextMenu(null); onPaste(); }} />
            <ContextBtn label="Duplicate" shortcut="Ctrl+D" disabled={!selectedElementIds.length} onClick={() => { setContextMenu(null); onDuplicate(); }} />
            <div className="my-1 border-t border-white/[0.06]" />
            <ContextBtn label="Bring Forward" disabled={!selectedElementIds.length} onClick={() => { setContextMenu(null); onMoveZ("forward"); }} />
            <ContextBtn label="Send Backward" disabled={!selectedElementIds.length} onClick={() => { setContextMenu(null); onMoveZ("backward"); }} />
            <ContextBtn label="Select Similar Color" disabled={!selectedElementIds.length} onClick={() => { setContextMenu(null); onSelectSimilarColor(); }} />
            <div className="my-1 border-t border-white/[0.06]" />
            <ContextBtn label="Delete" shortcut="Del" disabled={!selectedElementIds.length} onClick={() => { setContextMenu(null); onDelete(); }} />
          </div>
        )}

        {/* Split Comparison Divider Handle */}
        {effectiveMode === "split" && hasSource && (
          <div
            style={{ left: `${splitPercent}%` }}
            onPointerDown={(e) => {
              e.stopPropagation();
              setIsDraggingSplit(true);
            }}
            className="absolute inset-y-0 w-px bg-zinc-200/60 cursor-ew-resize z-20 flex items-center justify-center"
          >
            <div className="w-6 h-8 rounded-md bg-[#18181B] border border-white/20 shadow-md flex items-center justify-center gap-0.5">
              <span className="w-px h-3 bg-zinc-400" />
              <span className="w-px h-3 bg-zinc-400" />
            </div>
          </div>
        )}

        {/* Non-blocking Stage Progress Banner */}
        {isProcessing && (
          <div className="absolute top-6 left-1/2 -translate-x-1/2 z-30 bg-[#18181B]/95 border border-white/[0.12] rounded-md px-3.5 py-2 shadow-lg flex items-center gap-2.5">
            <div className="w-3.5 h-3.5 rounded-full border-2 border-zinc-600 border-t-zinc-100 animate-spin shrink-0" />
            <span className="text-xs font-medium text-zinc-200">
              {processingLabel || "Processing vector pipeline..."}
            </span>
          </div>
        )}

        {/* Bottom Hairline Canvas Telemetry */}
        <div className="absolute bottom-3 left-5 z-20 flex items-center gap-2 px-2.5 py-1 rounded bg-[#111214]/90 border border-white/[0.08] font-mono text-[11px] tabular-nums text-zinc-400 pointer-events-none">
          <span>
            {Math.round(vb.w)}&times;{Math.round(vb.h)}
          </span>
          <span className="text-zinc-600">&middot;</span>
          <span>{project.layers.length || project.stats?.layerCount || 1} layers</span>
          <span className="text-zinc-600">&middot;</span>
          <span>{project.stats?.pathCount || 0} paths</span>
          <span className="text-zinc-600">&middot;</span>
          <span>{kbLabel} KB</span>
          {selBBox && (
            <>
              <span className="text-zinc-600">&middot;</span>
              <span className="text-sky-400">
                x:{Math.round(selBBox.x)} y:{Math.round(selBBox.y)} {Math.round(selBBox.w)}&times;{Math.round(selBBox.h)}
              </span>
            </>
          )}
        </div>

        {(pan.x !== 0 || pan.y !== 0) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPan({ x: 0, y: 0 });
              onChangeZoom(1);
            }}
            className="absolute bottom-3 right-3 z-20 px-2.5 py-1 rounded bg-[#18181B] border border-white/[0.08] text-[11px] text-zinc-300 hover:text-white cursor-pointer flex items-center gap-1"
          >
            <RotateCw className="w-3 h-3" />
            <span>Recenter</span>
          </button>
        )}
      </div>
    </div>
  );
}

function ContextBtn({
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
      className={`w-full px-3 py-1.5 text-left flex items-center justify-between ${
        disabled
          ? "text-zinc-600 cursor-not-allowed"
          : "text-zinc-200 hover:bg-white/[0.08] hover:text-white cursor-pointer"
      }`}
    >
      <span>{label}</span>
      {shortcut && <span className="font-mono text-[10px] text-zinc-500">{shortcut}</span>}
    </button>
  );
}
