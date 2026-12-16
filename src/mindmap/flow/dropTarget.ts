import { dropWhereInBox } from "../../outline";
import type { RfNodeRect } from "./floating";

// Pure resolver for the canvas drag-reorder (#8): given the live node rects + where a topic was
// dragged, return which node it would drop on and WHERE within it (before/child/after). Combines
// direct box hits with a MindManager-style proximity halo around each topic's outward child side
// and above/below sibling gaps so users never have to cover a target topic's text to attach to it.
// Kept out of FlowMindMap so the hit-test + proximity decision are unit-tested.

export interface DropTarget {
  id: string;
  where: "before" | "child" | "after";
}

export type DropNodeRect = RfNodeRect & {
  data?: {
    tipLeft?: boolean;
    tipSide?: "left" | "right" | "top" | "bottom";
  };
};

// Proximity halo reaches (flow px): generous on the outward child side (matches COL_GAP=64 + margin)
// and tight above/below so hovering the gap between siblings snaps cleanly to before/after.
const OUTWARD_REACH = 84;
const ROOT_OUTWARD_REACH = 96;
const ROOT_VERTICAL_PAD = 24;
const VERTICAL_OUTWARD_REACH = 64;
const SIBLING_REACH = 26;

/** The drop target for a topic dragged to `dropPos` (its top-left): first checks direct containment
 *  inside any non-excluded node box, then falls back to the nearest MindManager-style proximity halo
 *  (outward child zone or above/below sibling gap). `excludeIds` is the dragged node + its subtree
 *  (you can't drop onto your own descendants). Pure. */
export function resolveDropTarget(
  nodes: readonly DropNodeRect[],
  draggedId: string,
  excludeIds: ReadonlySet<string>,
  dropPos: { x: number; y: number },
  rootId: string,
): DropTarget | null {
  const dragged = nodes.find((n) => n.id === draggedId);
  const cx = dropPos.x + (dragged?.measured?.width ?? 0) / 2;
  const cy = dropPos.y + (dragged?.measured?.height ?? 0) / 2;

  // 1. Direct containment inside a target box (exact band: top 25% before, middle 50% child, bottom 25% after).
  const hit = nodes.find((n) => {
    if (excludeIds.has(n.id)) return false;
    const w = n.measured?.width ?? 0;
    const h = n.measured?.height ?? 0;
    return (
      cx >= n.position.x && cx <= n.position.x + w && cy >= n.position.y && cy <= n.position.y + h
    );
  });
  if (hit) {
    return {
      id: hit.id,
      where: dropWhereInBox(cy, hit.position.y, hit.measured?.height ?? 0, hit.id === rootId),
    };
  }

  // 2. Proximity halo (MindManager-style): pick the closest non-excluded node whose outward child
  //    zone or sibling gap contains (cx, cy).
  let best: DropTarget | null = null;
  let bestDist2 = Number.POSITIVE_INFINITY;
  for (const n of nodes) {
    if (excludeIds.has(n.id)) continue;
    const w = n.measured?.width ?? 0;
    const h = n.measured?.height ?? 0;
    if (w <= 0 || h <= 0) continue;
    const left = n.position.x;
    const right = left + w;
    const top = n.position.y;
    const bottom = top + h;
    const isRoot = n.id === rootId;
    const tipSide = n.data?.tipSide ?? (n.data?.tipLeft ? "left" : "right");

    let where: DropTarget["where"] | null = null;
    if (isRoot) {
      if (
        cx >= left - ROOT_OUTWARD_REACH &&
        cx <= right + ROOT_OUTWARD_REACH &&
        cy >= top - ROOT_VERTICAL_PAD &&
        cy <= bottom + ROOT_VERTICAL_PAD
      ) {
        where = "child";
      }
    } else if (tipSide === "bottom") {
      if (
        cy > bottom &&
        cy <= bottom + VERTICAL_OUTWARD_REACH &&
        cx >= left - 12 &&
        cx <= right + 12
      ) {
        where = "child";
      } else if (cx >= left - SIBLING_REACH && cx < left && cy >= top - 12 && cy <= bottom + 12) {
        where = "before";
      } else if (cx > right && cx <= right + SIBLING_REACH && cy >= top - 12 && cy <= bottom + 12) {
        where = "after";
      }
    } else if (tipSide === "top") {
      if (cy >= top - VERTICAL_OUTWARD_REACH && cy < top && cx >= left - 12 && cx <= right + 12) {
        where = "child";
      } else if (cx >= left - SIBLING_REACH && cx < left && cy >= top - 12 && cy <= bottom + 12) {
        where = "before";
      } else if (cx > right && cx <= right + SIBLING_REACH && cy >= top - 12 && cy <= bottom + 12) {
        where = "after";
      }
    } else {
      // Standard horizontal branch (right-growing or left-growing).
      if (
        tipSide === "right" &&
        cx > right &&
        cx <= right + OUTWARD_REACH &&
        cy >= top - 8 &&
        cy <= bottom + 8
      ) {
        where = "child";
      } else if (
        tipSide === "left" &&
        cx >= left - OUTWARD_REACH &&
        cx < left &&
        cy >= top - 8 &&
        cy <= bottom + 8
      ) {
        where = "child";
      } else if (cx >= left - 16 && cx <= right + 16 && cy >= top - SIBLING_REACH && cy < top) {
        where = "before";
      } else if (
        cx >= left - 16 &&
        cx <= right + 16 &&
        cy > bottom &&
        cy <= bottom + SIBLING_REACH
      ) {
        where = "after";
      }
    }

    if (!where) continue;
    const dx = cx < left ? left - cx : cx > right ? cx - right : 0;
    const dy = cy < top ? top - cy : cy > bottom ? cy - bottom : 0;
    const dist2 = dx * dx + dy * dy;
    if (dist2 < bestDist2) {
      bestDist2 = dist2;
      best = { id: n.id, where };
    }
  }
  return best;
}
