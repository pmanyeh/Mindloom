import { ViewportPortal, useEdges, useNodes } from "@xyflow/react";
import { type CSSProperties, memo, useMemo } from "react";
import { t } from "../../i18n/registry";
import type { Boundary } from "../../model/types";
import { type BoundaryShape, boundaryPath, dashArray } from "./geometry";
import {
  BOUNDARY_PAD,
  type ResolvedBoundaryStyle,
  boundaryLabel,
  resolveBoundaryStyle,
} from "./style";
import type { EdgeData, TopicData } from "./types";

// Filled boundary boxes, rendered in the flow coordinate space via ViewportPortal so they
// pan/zoom with the map. Each box is the padded bbox of its member nodes (read from their
// live measured rects, automatically including any Callout Topics attached to member nodes),
// with an inline-editable fused label tab — a MindManager-style enclosure.

// Title-tab layout: a filled tab fused to the top edge of the outline (replacing the old floating
// pill). Colours come per-box from the resolved style, so a recoloured boundary re-tints its tab too.
const tabBase: CSSProperties = {
  position: "absolute",
  top: -19,
  left: 14,
  padding: "2px 9px",
  borderRadius: "7px 7px 0 0",
  fontSize: 11.5,
  fontWeight: 600,
  whiteSpace: "nowrap",
  color: "#fff",
};

/** One boundary box, resolved to its padded bbox in flow space + its shape / dash / colours. */
interface BoundaryBox {
  id: string;
  label: string;
  rawLabel: string;
  left: number;
  top: number;
  width: number;
  height: number;
  shape: BoundaryShape | undefined;
  dash: "solid" | "dashed" | "dotted" | undefined;
  style: ResolvedBoundaryStyle;
}

// The clickable border rim (px). The box interior stays pointer-transparent (so enclosed nodes still
// drag + the marquee still works); only this thin frame + the label chip select the boundary.
const RIM = 6;
const RIM_SIDES = [
  { side: "top", style: { top: 0, left: 0, right: 0, height: RIM } },
  { side: "bottom", style: { bottom: 0, left: 0, right: 0, height: RIM } },
  { side: "left", style: { top: 0, bottom: 0, left: 0, width: RIM } },
  { side: "right", style: { top: 0, bottom: 0, right: 0, width: RIM } },
] as const;

function Boundaries({
  boundaries,
  selectedId,
  editingId,
  onSelect,
  onStartEdit,
  onCommitLabel,
  onCancelEdit,
  onContextMenu,
  accent,
}: {
  boundaries: readonly Boundary[];
  selectedId?: string | null;
  editingId?: string | null;
  onSelect?: (id: string) => void;
  onStartEdit?: (id: string) => void;
  onCommitLabel?: (id: string, label: string) => void;
  onCancelEdit?: () => void;
  /** Right-click a boundary → open its context menu (recolour / shape / delete). */
  onContextMenu?: (e: React.MouseEvent, id: string) => void;
  /** Map-wide accent (meta.accentColor): the default colour for boundaries with no own colour. */
  accent?: string;
}) {
  const nodes = useNodes();
  const edges = useEdges();
  // Resolve each boundary's bbox once per node/boundary change instead of on every parent re-render
  // (panning, selection, menus, …). Automatically encloses Callout Topics and their subtrees
  // attached to any member node so callouts never poke outside the boundary frame.
  const boxes = useMemo<BoundaryBox[]>(() => {
    if (boundaries.length === 0) return [];
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const calloutKidsByHost = new Map<string, string[]>();
    for (const n of nodes) {
      const nd = n.data as TopicData | undefined;
      if (nd?.isCallout && nd.calloutHostId) {
        const list = calloutKidsByHost.get(nd.calloutHostId);
        if (list) list.push(n.id);
        else calloutKidsByHost.set(nd.calloutHostId, [n.id]);
      }
    }
    const branchKids = new Map<string, string[]>();
    for (const e of edges) {
      const ed = e.data as EdgeData | undefined;
      if (ed?.crosslink || ed?.calloutStem) continue;
      const list = branchKids.get(e.source);
      if (list) list.push(e.target);
      else branchKids.set(e.source, [e.target]);
    }
    const out: BoundaryBox[] = [];
    for (const b of boundaries) {
      const enclosed = new Set(b.nodeIds);
      const queue = [...b.nodeIds];
      while (queue.length > 0) {
        const cur = queue.pop() as string;
        for (const coId of calloutKidsByHost.get(cur) ?? []) {
          if (enclosed.has(coId)) continue;
          enclosed.add(coId);
          queue.push(coId);
        }
        const curNode = byId.get(cur);
        const curData = curNode?.data as TopicData | undefined;
        if (curData?.isCallout || curData?.inCallout) {
          for (const chId of branchKids.get(cur) ?? []) {
            if (enclosed.has(chId)) continue;
            enclosed.add(chId);
            queue.push(chId);
          }
        }
      }
      let minX = Number.POSITIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;
      let found = 0;
      for (const id of enclosed) {
        const n = byId.get(id);
        if (!n) continue;
        const w = n.measured?.width ?? 0;
        const h = n.measured?.height ?? 0;
        minX = Math.min(minX, n.position.x);
        minY = Math.min(minY, n.position.y);
        maxX = Math.max(maxX, n.position.x + w);
        maxY = Math.max(maxY, n.position.y + h);
        found += 1;
      }
      if (found === 0) continue;
      out.push({
        id: b.id,
        label: boundaryLabel(b.label),
        rawLabel: b.label ?? "",
        left: minX - BOUNDARY_PAD,
        top: minY - BOUNDARY_PAD,
        width: maxX - minX + 2 * BOUNDARY_PAD,
        height: maxY - minY + 2 * BOUNDARY_PAD,
        shape: b.shape,
        dash: b.dash,
        style: resolveBoundaryStyle(b.color, accent),
      });
    }
    return out;
  }, [nodes, edges, boundaries, accent]);

  if (boxes.length === 0) return null;

  return (
    <ViewportPortal>
      {boxes.map((b) => {
        const selected = b.id === selectedId;
        const isEditing = b.id === editingId;
        const d = boundaryPath(b.shape, 0, 0, b.width, b.height);
        const gid = `bgrad-${b.id}`;
        const dash = dashArray(b.dash);
        const tab: CSSProperties = { ...tabBase, background: b.style.stroke };
        return (
          <div
            key={b.id}
            style={{
              position: "absolute",
              left: b.left,
              top: b.top,
              width: b.width,
              height: b.height,
              // The box itself never blocks pointer events — enclosed nodes keep dragging and the
              // marquee keeps working. The rim strips + tab below opt back in to catch selection.
              pointerEvents: "none",
            }}
          >
            {/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative enclosure outline (aria-hidden) */}
            <svg
              width={b.width}
              height={b.height}
              style={{ position: "absolute", inset: 0, overflow: "visible" }}
              aria-hidden
            >
              <defs>
                <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={b.style.fillTop} />
                  <stop offset="1" stopColor={b.style.fillBottom} />
                </linearGradient>
              </defs>
              {/* Selection halo (view-only, additive — never exported, so canvas == export holds). */}
              {selected ? (
                <path d={d} fill="none" stroke={b.style.stroke} strokeWidth={5} opacity={0.35} />
              ) : null}
              <path
                d={d}
                fill={`url(#${gid})`}
                stroke={b.style.stroke}
                strokeWidth={1.5}
                strokeDasharray={dash || undefined}
              />
            </svg>
            {isEditing ? (
              <input
                // biome-ignore lint/a11y/noAutofocus: inline editor opened by double-click or context menu.
                autoFocus
                defaultValue={b.rawLabel}
                aria-label={t("panel.boundaryLabel")}
                placeholder={t("panel.boundaryLabel")}
                className="nodrag nopan"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") {
                    onCommitLabel?.(b.id, (e.target as HTMLInputElement).value);
                  } else if (e.key === "Escape") {
                    onCancelEdit?.();
                  }
                }}
                onBlur={(e) => onCommitLabel?.(b.id, e.target.value)}
                style={{
                  ...tab,
                  top: -22,
                  color: "var(--ed-ink, #1e293b)",
                  background: "var(--mm-node-bg, #ffffff)",
                  border: `1.5px solid ${b.style.stroke}`,
                  borderRadius: 6,
                  outline: "none",
                  width: 132,
                  pointerEvents: "auto",
                  zIndex: 8,
                }}
              />
            ) : b.label ? (
              onSelect ? (
                <button
                  type="button"
                  className="nodrag nopan"
                  onClick={() => onSelect(b.id)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onStartEdit?.(b.id);
                  }}
                  onContextMenu={(e) => onContextMenu?.(e, b.id)}
                  title={`Select boundary "${b.label}"`}
                  style={{ ...tab, cursor: "pointer", pointerEvents: "auto", border: "none" }}
                >
                  {b.label}
                </button>
              ) : (
                <div style={tab}>{b.label}</div>
              )
            ) : null}
            {onSelect
              ? RIM_SIDES.map(({ side, style }) => (
                  <button
                    key={side}
                    type="button"
                    className="nodrag nopan"
                    aria-label={`Select boundary${b.label ? ` "${b.label}"` : ""}`}
                    onClick={() => onSelect(b.id)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onStartEdit?.(b.id);
                    }}
                    onContextMenu={(e) => onContextMenu?.(e, b.id)}
                    style={{
                      position: "absolute",
                      ...style,
                      padding: 0,
                      border: "none",
                      background: "transparent",
                      pointerEvents: "auto",
                      cursor: "pointer",
                    }}
                  />
                ))
              : null}
          </div>
        );
      })}
    </ViewportPortal>
  );
}

const MemoBoundaries = memo(Boundaries);
export { MemoBoundaries as Boundaries };
