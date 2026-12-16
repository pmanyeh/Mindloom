import type { MapNode, MindMapDoc } from "../../model/types";
import type { LayoutKind } from "../contract";
import { type SelectDir, assignSides } from "./ops";

/** Result of visual arrow-key navigation: target node to select, plus an optional collapsed node
 *  that must be expanded first so the target becomes visible (MM-BEH-002 Q5-3). */
export interface ArrowNavResult {
  targetId: string;
  expandId?: string;
}

function findChain(root: MapNode, id: string, trail: MapNode[] = []): MapNode[] | null {
  trail.push(root);
  if (root.id === id) return trail;
  for (const c of root.children) {
    const hit = findChain(c, id, trail);
    if (hit) return hit;
  }
  trail.pop();
  return null;
}

/** Pick the first (fromStart=true, for ↓) or last (fromStart=false, for ↑) visible node inside
 *  `branch` at `targetDepth`, stepping up toward `branchDepth` if no visible node exists at that
 *  level (collapsed branches are never descended into). Pure. */
function pickAtOrAboveDepth(
  branch: MapNode,
  branchDepth: number,
  targetDepth: number,
  fromStart: boolean,
): MapNode {
  const byDepth = new Map<number, MapNode[]>();
  const walk = (n: MapNode, d: number) => {
    const list = byDepth.get(d);
    if (list) list.push(n);
    else byDepth.set(d, [n]);
    if (d >= targetDepth || n.collapsed) return;
    for (const c of n.children) walk(c, d + 1);
  };
  walk(branch, branchDepth);
  for (let d = targetDepth; d >= branchDepth; d--) {
    const list = byDepth.get(d);
    if (list && list.length > 0) return fromStart ? list[0] : list[list.length - 1];
  }
  return branch;
}

/** Visual, layout-aware arrow-key navigation (P4-B2 / MM-BEH-002):
 *  - Two-sided (`side`): Root → enters first right main, ← enters first left main; left-side nodes
 *    use ← outward / → inward; ↑/↓ stay strictly on the same visual half (never cross to the other
 *    side without passing through Root).
 *  - Outward arrow on a collapsed node with children returns `expandId` so the caller expands it
 *    and selects its first child.
 *  - Cross-branch ↑/↓ (deliberate Mindloom rule): at the end of a sibling list, jumps to the
 *    next/previous branch on the same half at the SAME open depth (first for ↓, last for ↑),
 *    stepping up level-by-level if that branch has no open node at the same depth. Pure. */
export function arrowNavigate(
  doc: MindMapDoc,
  id: string,
  dir: SelectDir,
  kind: LayoutKind = "side",
): ArrowNavResult | null {
  let chain = findChain(doc.root, id);
  let isCentral = true;
  if (!chain) {
    isCentral = false;
    for (const f of doc.floatingTopics ?? []) {
      const hit = findChain(f, id);
      if (hit) {
        chain = hit;
        break;
      }
    }
  }
  if (!chain || chain.length === 0) return null;

  const depth = chain.length - 1;
  const node = chain[depth];
  const isTwoSided = isCentral && kind === "side";
  const isVertical = isCentral && (kind === "org-down" || kind === "org-up");

  const rootSides = isTwoSided ? assignSides(doc.root.children) : null;
  const rightMains = rootSides ? doc.root.children.filter((_, i) => rootSides[i] !== "left") : [];
  const leftMains = rootSides ? doc.root.children.filter((_, i) => rootSides[i] === "left") : [];

  // Root node: enter the first child on the requested visual side.
  if (depth === 0) {
    if (isTwoSided) {
      if (dir === "right" && rightMains.length > 0) {
        return {
          targetId: rightMains[0].id,
          ...(node.collapsed ? { expandId: node.id } : {}),
        };
      }
      if (dir === "left" && leftMains.length > 0) {
        return {
          targetId: leftMains[0].id,
          ...(node.collapsed ? { expandId: node.id } : {}),
        };
      }
      return null;
    }
    const outward: SelectDir =
      kind === "left" && isCentral
        ? "left"
        : kind === "org-down" && isCentral
          ? "down"
          : kind === "org-up" && isCentral
            ? "up"
            : "right";
    if (dir === outward && node.children.length > 0) {
      return {
        targetId: node.children[0].id,
        ...(node.collapsed ? { expandId: node.id } : {}),
      };
    }
    return null;
  }

  // Non-root node: determine visual side and outward/inward/sibling directions.
  const mainIndex = isTwoSided ? doc.root.children.findIndex((c) => c.id === chain[1].id) : -1;
  const branchSide: "left" | "right" = isTwoSided
    ? mainIndex >= 0 && rootSides?.[mainIndex] === "left"
      ? "left"
      : "right"
    : kind === "left" && isCentral
      ? "left"
      : "right";

  const outward: SelectDir = isVertical
    ? kind === "org-down"
      ? "down"
      : "up"
    : branchSide === "left"
      ? "left"
      : "right";
  const inward: SelectDir = isVertical
    ? kind === "org-down"
      ? "up"
      : "down"
    : branchSide === "left"
      ? "right"
      : "left";
  const prevDir: SelectDir = isVertical ? "left" : "up";
  const nextDir: SelectDir = isVertical ? "right" : "down";

  if (dir === inward) return { targetId: chain[depth - 1].id };
  if (dir === outward) {
    if (node.children.length === 0) return null;
    return {
      targetId: node.children[0].id,
      ...(node.collapsed ? { expandId: node.id } : {}),
    };
  }
  if (dir !== prevDir && dir !== nextDir) return null;

  const step = dir === nextDir ? 1 : -1;
  const siblingsAt = (ancDepth: number): MapNode[] => {
    if (ancDepth === 0 && isTwoSided) return branchSide === "left" ? leftMains : rightMains;
    return chain[ancDepth].children;
  };

  for (let ancDepth = depth - 1; ancDepth >= 0; ancDepth--) {
    const sibs = siblingsAt(ancDepth);
    const curIdx = sibs.findIndex((s) => s.id === chain[ancDepth + 1].id);
    const nextIdx = curIdx + step;
    if (curIdx >= 0 && nextIdx >= 0 && nextIdx < sibs.length) {
      const target = pickAtOrAboveDepth(sibs[nextIdx], ancDepth + 1, depth, step > 0);
      return { targetId: target.id };
    }
  }
  return null;
}

/** Contiguous sibling range between `anchorId` and `targetId` for Shift+Click selection (D-2).
 *  Respects visual left/right halves for depth-1 mains in two-sided mode. Returns null when the
 *  two nodes are not siblings on the same visual group (caller falls back to additive select). */
export function siblingRangeIds(
  doc: MindMapDoc,
  anchorId: string,
  targetId: string,
  kind: LayoutKind = "side",
): string[] | null {
  if (anchorId === targetId) return [targetId];
  const findParentAndContainer = (
    id: string,
  ): { parent: MapNode | null; container: MapNode[]; index: number } | null => {
    const walk = (n: MapNode): { parent: MapNode; container: MapNode[]; index: number } | null => {
      for (let i = 0; i < n.children.length; i++) {
        if (n.children[i].id === id) return { parent: n, container: n.children, index: i };
        const hit = walk(n.children[i]);
        if (hit) return hit;
      }
      return null;
    };
    const central = walk(doc.root);
    if (central) return central;
    const floats = doc.floatingTopics ?? [];
    for (let i = 0; i < floats.length; i++) {
      if (floats[i].id === id) return { parent: null, container: floats, index: i };
      const hit = walk(floats[i]);
      if (hit) return hit;
    }
    return null;
  };

  const a = findParentAndContainer(anchorId);
  const b = findParentAndContainer(targetId);
  if (!a || !b || a.container !== b.container) return null;
  let list = a.container;
  if (a.parent?.id === doc.root.id && kind === "side") {
    const sides = assignSides(doc.root.children);
    const sideA = sides[a.index];
    const sideB = sides[b.index];
    if (sideA !== sideB) return null;
    list = doc.root.children.filter((_, i) => sides[i] === sideA);
  }
  const ia = list.findIndex((n) => n.id === anchorId);
  const ib = list.findIndex((n) => n.id === targetId);
  if (ia < 0 || ib < 0) return null;
  const lo = Math.min(ia, ib);
  const hi = Math.max(ia, ib);
  return list.slice(lo, hi + 1).map((n) => n.id);
}
