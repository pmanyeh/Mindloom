import { t } from "../../i18n/registry";
import "./messages";
import {
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  useEdges,
  useInternalNode,
  useNodes,
  useReactFlow,
} from "@xyflow/react";
import { type PointerEvent as ReactPointerEvent, memo, useMemo, useRef, useState } from "react";
import { arrowHeadPath } from "./arrowhead";
import { type Box, crosslinkGeometry, curveFromHandle, floatingPoints, nodeBox } from "./floating";
import { type HopSegment, hopPath } from "./lineJumps";
import { useLinkEdit } from "./linkEdit";
import { resolveLinkStyle } from "./style";
import type { EdgeData, FlowEdge } from "./types";

/** A live React Flow node's on-screen box (top-left + size → centre + size). This app has no
 *  sub-flow parenting, so `position` is already absolute — matching the exporter's rects. */
function boxOfNode(n: {
  position: { x: number; y: number };
  measured?: { width?: number; height?: number };
}): Box {
  const w = n.measured?.width ?? 0;
  const h = n.measured?.height ?? 0;
  return { cx: n.position.x + w / 2, cy: n.position.y + h / 2, w, h };
}

/**
 * Build the chord segments for EVERY relationship on the canvas, from the live node positions —
 * the same endpoint geometry (floatingPoints over node rects) the SVG exporter uses, so the hop
 * crossings match on screen and in exports. `order` is the edge's array index, so the hopper choice
 * (higher order hops) is stable + identical to the exporter, which walks edges in the same order.
 */
function collectSegments(
  crosslinks: { id: string; source: string; target: string }[],
  nodeBox: Map<string, Box>,
): HopSegment[] {
  const segs: HopSegment[] = [];
  crosslinks.forEach((e, i) => {
    const s = nodeBox.get(e.source);
    const tgt = nodeBox.get(e.target);
    if (!s || !tgt) return;
    const { sx, sy, tx, ty } = floatingPoints(s, tgt);
    segs.push({ id: e.id, order: i, sx, sy, tx, ty, fromId: e.source, toId: e.target });
  });
  return segs;
}

// Cross-link / relationship: a dashed floating bezier with a directional arrowhead and an optional
// label chip. Floating (border-to-border) so it routes sensibly in any layout, unlike a fixed-handle
// edge. Rendered via BaseEdge so it carries a wide invisible hit-area — the thin dashed line is easy
// to double-click (rename) or right-click (delete).
//
// LINE-JUMPS: when meta.lineJumps is on (carried as data.lineJumps), the visible line is drawn as
// the straight CHORD with a semicircular hop cut in wherever it crosses another relationship — from
// the shared pure helper (lineJumps.ts) that the SVG exporter also uses, so canvas == export. The
// wide bezier hit-area + arrowhead + label are unchanged (the gentle curve keeps the hit-area within
// reach of the chord), so rename/delete still work.

function CrosslinkEdgeImpl({ id, source, target, label, data, selected }: EdgeProps<FlowEdge>) {
  const linkEdit = useLinkEdit();
  const { screenToFlowPosition } = useReactFlow();
  // While either Bezier handle is dragged, preview locally at 60fps and commit ONCE on pointer-up.
  const [previewHandles, setPreviewHandles] = useState<{
    c1: { x: number; y: number };
    c2: { x: number; y: number };
  } | null>(null);
  const dragRef = useRef<{
    which: 1 | 2;
    c1: { x: number; y: number };
    c2: { x: number; y: number };
    moved: boolean;
  } | null>(null);
  const s = useInternalNode(source);
  // `tgt`, not `t` — a local named `t` shadows the imported translation function, which makes
  // t("…") uncallable in this component. tsc catches it as "not callable"; the rename avoids it.
  const tgt = useInternalNode(target);
  // Subscribe to all nodes + edges so the hops re-compute live as ANY node moves or a relationship
  // is added/removed (not just when THIS edge's own endpoints move).
  const nodes = useNodes();
  const edges = useEdges<FlowEdge>();
  const lineJumps = data?.lineJumps;
  // Line-jumps are O(nodes) to build the box map + O(crosslinks²) to scan crossings — far too much
  // to redo on every render (every parent re-render, hover, selection change). React Flow hands us a
  // fresh `nodes` array reference whenever any node moves (drag) or is added/removed, and a fresh
  // `edges` array when relationships change, so keying the memo on (nodes, edges, id, lineJumps)
  // recomputes exactly when the geometry that feeds the hops actually changes — and caches every
  // other render. Identical output to the previous per-render compute; just not repeated needlessly.
  const hopPathStr = useMemo(() => {
    if (!lineJumps) return null;
    const nodeBox = new Map<string, Box>();
    for (const n of nodes) nodeBox.set(n.id, boxOfNode(n));
    const crosslinks = edges.filter((e) => (e.data as EdgeData | undefined)?.crosslink);
    const segs = collectSegments(crosslinks, nodeBox);
    const self = segs.find((seg) => seg.id === id);
    return self ? hopPath(self, segs) : null;
  }, [nodes, edges, id, lineJumps]);
  if (!s || !tgt) return null;
  const sBox = nodeBox(s);
  const tBox = nodeBox(tgt);
  // Built from the SHARED helper the exporter uses, so the cubic Bezier and perimeter-sliding
  // anchors match on screen and in SVG/HTML5 exports (canvas == export).
  const {
    sx,
    sy,
    tx,
    ty,
    path: bezier,
    labelX,
    labelY,
    c1x,
    c1y,
    c2x,
    c2y,
  } = crosslinkGeometry(
    sBox,
    tBox,
    data?.curve,
    previewHandles?.c1 ?? data?.c1,
    previewHandles?.c2 ?? data?.c2,
  );
  const { color, width, dasharray, arrowAtTarget, arrowAtSource } = resolveLinkStyle(
    data ?? {},
    data?.accent,
  );
  const dimOpacity = data?.dimmed ? 0.12 : 1;

  const visiblePath = hopPathStr ?? bezier;
  const showHandles = selected && !hopPathStr && linkEdit?.editingId !== id;
  const HANDLE_BLUE = "#2b86f6";

  const makeHandleProps = (which: 1 | 2) => ({
    className: "nodrag nopan",
    title: t("canvas.dragToReshapeTheRelationship"),
    "aria-label": `${t("canvas.reshapeRelationship")} ${which}`,
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      (e.target as Element).setPointerCapture?.(e.pointerId);
      const init = {
        which,
        c1: { x: c1x - sBox.cx, y: c1y - sBox.cy },
        c2: { x: c2x - tBox.cx, y: c2y - tBox.cy },
        moved: false,
      };
      dragRef.current = init;
      setPreviewHandles({ c1: init.c1, c2: init.c2 });
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d || d.which !== which) return;
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const next =
        which === 1
          ? { c1: { x: p.x - sBox.cx, y: p.y - sBox.cy }, c2: d.c2 }
          : { c1: d.c1, c2: { x: p.x - tBox.cx, y: p.y - tBox.cy } };
      d.c1 = next.c1;
      d.c2 = next.c2;
      d.moved = true;
      setPreviewHandles(next);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d || d.which !== which) return;
      dragRef.current = null;
      (e.target as Element).releasePointerCapture?.(e.pointerId);
      if (d.moved) {
        if (linkEdit?.setHandles) {
          linkEdit.setHandles(id, d.c1, d.c2);
        } else {
          const midX = (sx + 3 * (sBox.cx + d.c1.x) + 3 * (tBox.cx + d.c2.x) + tx) / 8;
          const midY = (sy + 3 * (sBox.cy + d.c1.y) + 3 * (tBox.cy + d.c2.y) + ty) / 8;
          linkEdit?.setCurve(id, curveFromHandle(sx, sy, tx, ty, midX, midY));
        }
      }
      setPreviewHandles(null);
    },
    style: {
      position: "absolute" as const,
      transform: `translate(-50%, -50%) translate(${which === 1 ? c1x : c2x}px, ${which === 1 ? c1y : c2y}px)`,
      width: 11,
      height: 11,
      borderRadius: "50%",
      background: HANDLE_BLUE,
      border: "1.5px solid #ffffff",
      boxShadow: "0 1px 4px rgba(0, 0, 0, 0.32)",
      cursor: "grab",
      pointerEvents: "all" as const,
      zIndex: 7,
    },
  });

  return (
    <>
      {selected ? (
        // A wider translucent halo under the line marks the selected relationship (no hit-area, solid).
        <BaseEdge
          path={visiblePath}
          interactionWidth={0}
          style={{ stroke: color, strokeWidth: width + 6, opacity: 0.25 }}
        />
      ) : null}
      <BaseEdge
        path={visiblePath}
        interactionWidth={20}
        style={{
          stroke: color,
          strokeWidth: width,
          strokeDasharray: dasharray || undefined,
          opacity: dimOpacity,
        }}
      />
      {arrowAtTarget ? (
        <path
          d={arrowHeadPath(tx, ty, hopPathStr ? sx : c2x, hopPathStr ? sy : c2y, 6 + width * 2)}
          fill={color}
          style={{ opacity: dimOpacity }}
        />
      ) : null}
      {arrowAtSource ? (
        <path
          d={arrowHeadPath(sx, sy, hopPathStr ? tx : c1x, hopPathStr ? ty : c1y, 6 + width * 2)}
          fill={color}
          style={{ opacity: dimOpacity }}
        />
      ) : null}
      {showHandles ? (
        // MindManager-style dual cubic-Bezier tangent arms + blue endpoint rings (◎───●).
        <g style={{ pointerEvents: "none" }}>
          <line x1={sx} y1={sy} x2={c1x} y2={c1y} stroke={HANDLE_BLUE} strokeWidth={1.5} />
          <line x1={tx} y1={ty} x2={c2x} y2={c2y} stroke={HANDLE_BLUE} strokeWidth={1.5} />
          <circle cx={sx} cy={sy} r={5} fill="#ffffff" stroke={HANDLE_BLUE} strokeWidth={2.5} />
          <circle cx={tx} cy={ty} r={5} fill="#ffffff" stroke={HANDLE_BLUE} strokeWidth={2.5} />
        </g>
      ) : null}
      {showHandles ? (
        <EdgeLabelRenderer>
          <div {...makeHandleProps(1)} />
          <div {...makeHandleProps(2)} />
        </EdgeLabelRenderer>
      ) : null}
      {linkEdit?.editingId === id ? (
        <EdgeLabelRenderer>
          <input
            // biome-ignore lint/a11y/noAutofocus: inline editor opened by an explicit double-click.
            autoFocus
            defaultValue={typeof label === "string" ? label : ""}
            aria-label={t("panel.relationshipLabel")}
            className="nodrag nopan"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Enter") linkEdit.commit(id, (e.target as HTMLInputElement).value);
              else if (e.key === "Escape") linkEdit.cancel();
            }}
            onBlur={(e) => linkEdit.commit(id, e.target.value)}
            placeholder={t("canvas.label")}
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              fontSize: 12,
              width: 120,
              padding: "1px 4px",
              border: `1px solid ${color}`,
              borderRadius: 4,
              pointerEvents: "all",
            }}
          />
        </EdgeLabelRenderer>
      ) : label ? (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            onDoubleClick={(e) => {
              e.stopPropagation();
              linkEdit?.startEdit?.(id);
            }}
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              fontSize: 12,
              color,
              background: "var(--mm-node-bg, #ffffff)",
              padding: "1px 5px",
              borderRadius: 4,
              pointerEvents: "all",
              cursor: "pointer",
              opacity: dimOpacity,
            }}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
      {data?.showLinkTypes && data?.linkType && data.linkType !== "relates-to" ? (
        // Type pill (B3): the semantic category as a small solid pill near the arrowhead, distinct from
        // the user's free label chip at the midpoint. Only for a non-default type, only when the map has
        // meta.showLinkTypes on. Sits 72% along the chord so it clears the midpoint label/handle.
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${sx + (tx - sx) * 0.72}px, ${sy + (ty - sy) * 0.72}px)`,
              fontSize: 10,
              fontWeight: 600,
              color: "#fff",
              background: color,
              padding: "0 5px",
              borderRadius: 8,
              pointerEvents: "none",
              opacity: dimOpacity,
              whiteSpace: "nowrap",
            }}
          >
            {data.linkType}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

// Memoised: like the other flow components, the props shallow-compare equal across unrelated parent
// re-renders, while the live geometry (node movement, relationship add/remove, line-jump recompute)
// flows through the store-subscribing hooks + the useMemo above — neither of which memo blocks.
export const CrosslinkEdge = memo(CrosslinkEdgeImpl);
