import { ViewportPortal, useNodes, useStore } from "@xyflow/react";
import { type CSSProperties, memo, useEffect, useMemo, useRef, useState } from "react";
import type { Callout } from "../../model/types";
import { resolveCalloutStyle } from "./style";

// Anchored callout bubbles (MindManager-style sticky annotations), rendered in flow space via
// ViewportPortal so they pan/zoom with the map. Each bubble's bottom-centre sits at its node's
// top-centre plus the callout's (dx,dy) offset, joined by a short dashed connector. Text is
// inline-editable (double-click); bubbles can be dragged to reposition (dx,dy), clicked to select,
// right-clicked for colour/delete, or removed via ×. Because React Flow's `.react-flow__viewport`
// sets `pointer-events: none`, each bubble explicitly opts back in with `pointerEvents: "auto"`.

export interface CalloutAnchor {
  nodeId: string;
  callout: Callout;
}

// Bubble layout (colours come per-callout from the resolved style → a recoloured callout re-tints).
const BUBBLE_BASE: CSSProperties = {
  position: "absolute",
  left: 0,
  top: 0,
  transform: "translate(-50%, -100%)",
  width: "max-content",
  maxWidth: 180,
  minWidth: 36,
  display: "flex",
  alignItems: "flex-start",
  gap: 6,
  padding: "3px 8px",
  borderRadius: 8,
  fontSize: 12,
  lineHeight: 1.3,
  boxShadow: "0 1px 3px rgba(0,0,0,0.15)",
  whiteSpace: "pre-wrap",
  pointerEvents: "auto",
};

/** A callout resolved to its anchored position (bubble bottom-centre) in flow space. */
interface PlacedCallout {
  nodeId: string;
  callout: Callout;
  left: number;
  top: number;
  nodeH: number;
}

/** The inline editor for a callout bubble. Split out so a mount-time `useEffect` can focus and
 *  select the textarea (the bubble the user just opened) without an `autoFocus` attribute — same
 *  UX, no a11y lint suppression. It mounts only while that bubble is being edited. */
function CalloutEditor({
  initialText,
  onCommit,
  onCancel,
}: {
  initialText: string;
  onCommit: (text: string) => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.select();
  }, []);
  return (
    <textarea
      ref={ref}
      defaultValue={initialText}
      rows={2}
      style={{
        width: 150,
        border: "none",
        background: "transparent",
        outline: "none",
        resize: "none",
        font: "inherit",
        color: "inherit",
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          onCommit((e.target as HTMLTextAreaElement).value);
        } else if (e.key === "Escape") {
          e.preventDefault();
          onCancel();
        }
      }}
      onBlur={(e) => onCommit(e.target.value)}
    />
  );
}

function Callouts({
  items,
  onCommit,
  onDelete,
  onMove,
  autoEditId,
  onAutoEditConsumed,
  selectedId,
  onSelect,
  onContextMenu,
}: {
  items: CalloutAnchor[];
  onCommit: (nodeId: string, calloutId: string, text: string) => void;
  onDelete: (nodeId: string, calloutId: string) => void;
  /** Reposition a callout bubble in flow units relative to its anchor node. */
  onMove?: (nodeId: string, calloutId: string, dx: number, dy: number) => void;
  /** Optional callout id to immediately open in inline edit mode (e.g. freshly created). */
  autoEditId?: string | null;
  onAutoEditConsumed?: () => void;
  selectedId?: string | null;
  onSelect?: (nodeId: string, calloutId: string) => void;
  /** Right-click a callout → open its context menu (recolour / delete). */
  onContextMenu?: (e: React.MouseEvent, nodeId: string, calloutId: string) => void;
}) {
  const nodes = useNodes();
  const zoom = useStore((s) => s.transform[2]) || 1;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const draggedRef = useRef(false);
  useEffect(() => {
    if (!autoEditId) return;
    if (items.some((it) => it.callout.id === autoEditId)) {
      setEditingId(autoEditId);
      onAutoEditConsumed?.();
    }
  }, [autoEditId, items, onAutoEditConsumed]);
  // Resolve each callout's anchor once per node/item change, not on every parent re-render (and not
  // when only `editingId` flips). `nodes` is a fresh reference whenever an anchor node moves, so the
  // bubbles still follow drags live — identical placement, just no redundant per-render math.
  const placed = useMemo<PlacedCallout[]>(() => {
    if (items.length === 0) return [];
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const out: PlacedCallout[] = [];
    for (const { nodeId, callout } of items) {
      const n = byId.get(nodeId);
      if (!n) continue;
      const w = n.measured?.width ?? n.initialWidth ?? 0;
      const h = n.measured?.height ?? n.initialHeight ?? 0;
      out.push({
        nodeId,
        callout,
        left: n.position.x + w / 2 + callout.dx,
        top: n.position.y + callout.dy,
        nodeH: h,
      });
    }
    return out;
  }, [nodes, items]);

  if (placed.length === 0) return null;

  return (
    <ViewportPortal>
      {placed.map(({ nodeId, callout, left, top, nodeH }) => {
        const editing = editingId === callout.id;
        const selected = callout.id === selectedId;
        const dragging = drag?.id === callout.id;
        const offX = dragging ? drag.dx : 0;
        const offY = dragging ? drag.dy : 0;
        const curDx = callout.dx + offX;
        const curDy = callout.dy + offY;
        const below = curDy > nodeH / 2;
        const style = resolveCalloutStyle(callout.color);
        return (
          <div
            key={callout.id}
            className="nodrag nopan"
            style={{
              position: "absolute",
              left: left + offX,
              top: top + offY,
              zIndex: selected || editing || dragging ? 10 : 5,
            }}
          >
            {/* dashed connector from the node's top-centre (or bottom-centre when dragged below) to the bubble */}
            {/* biome-ignore lint/a11y/noSvgWithoutTitle: purely decorative connector (aria-hidden) */}
            <svg
              width="1"
              height="1"
              style={{ position: "absolute", overflow: "visible", pointerEvents: "none" }}
              aria-hidden
            >
              <line
                x1={-curDx}
                y1={below ? nodeH - curDy : -curDy}
                x2={0}
                y2={below ? -12 : 0}
                stroke={style.connector}
                strokeWidth={1.5}
                strokeDasharray="3 3"
              />
            </svg>
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: a click selects the bubble; keyboard
                access to overlays is out of scope (canvas affordance, mirrors node selection). */}
            <div
              data-mm-callout={callout.id}
              style={{
                ...BUBBLE_BASE,
                background: style.bg,
                color: style.text,
                border: `1px solid ${style.stroke}`,
                cursor: editing ? "text" : dragging ? "grabbing" : "grab",
                userSelect: editing ? "text" : "none",
                boxShadow: selected
                  ? `0 0 0 2px ${style.stroke}, ${BUBBLE_BASE.boxShadow}`
                  : BUBBLE_BASE.boxShadow,
              }}
              onMouseDown={(e) => {
                if (editing || e.button !== 0) return;
                if ((e.target as HTMLElement).closest("button")) return;
                e.stopPropagation();
                draggedRef.current = false;
                const startX = e.clientX;
                const startY = e.clientY;
                const onMoveWin = (ev: MouseEvent) => {
                  const dx = (ev.clientX - startX) / zoom;
                  const dy = (ev.clientY - startY) / zoom;
                  if (
                    !draggedRef.current &&
                    Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4
                  ) {
                    return;
                  }
                  draggedRef.current = true;
                  setDrag({ id: callout.id, dx, dy });
                };
                const onUpWin = (ev: MouseEvent) => {
                  window.removeEventListener("mousemove", onMoveWin);
                  window.removeEventListener("mouseup", onUpWin);
                  setDrag(null);
                  if (draggedRef.current) {
                    const dx = Math.round(callout.dx + (ev.clientX - startX) / zoom);
                    const dy = Math.round(callout.dy + (ev.clientY - startY) / zoom);
                    onMove?.(nodeId, callout.id, dx, dy);
                  }
                };
                window.addEventListener("mousemove", onMoveWin);
                window.addEventListener("mouseup", onUpWin);
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (!draggedRef.current) onSelect?.(nodeId, callout.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                setEditingId(callout.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onContextMenu?.(e, nodeId, callout.id);
              }}
            >
              {editing ? (
                <CalloutEditor
                  initialText={callout.text}
                  onCommit={(text) => {
                    onCommit(nodeId, callout.id, text);
                    setEditingId(null);
                  }}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <>
                  <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    {callout.text || "…"}
                  </span>
                  <button
                    type="button"
                    title="Delete callout"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(nodeId, callout.id);
                    }}
                    style={{
                      flexShrink: 0,
                      border: "none",
                      background: "transparent",
                      color: style.text,
                      cursor: "pointer",
                      lineHeight: 1,
                      padding: 0,
                      fontSize: 13,
                    }}
                  >
                    ×
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
    </ViewportPortal>
  );
}

const MemoCallouts = memo(Callouts);
export { MemoCallouts as Callouts };
