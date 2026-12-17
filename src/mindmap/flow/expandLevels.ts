import type { MapNode, MindMapDoc } from "../../model/types";
import { type OpResult, findAnyNode } from "./ops";

// Branch-scoped level expand/collapse (MindManager right-click "Expand" + Shift+Alt+0..9 / . / ,).
// Kept in its own lazy module under flow/ so ops.ts (eager entry chunk) stays at 0 bytes delta.

/** Count total descendants and maximum relative depth below `node` (0 for a leaf). */
export function branchDepthInfo(node: MapNode): { maxDepth: number; descendants: number } {
  let maxDepth = 0;
  let descendants = 0;
  const walk = (n: MapNode, depth: number): void => {
    for (const ch of n.children) {
      descendants += 1;
      if (depth + 1 > maxDepth) maxDepth = depth + 1;
      walk(ch, depth + 1);
    }
  };
  walk(node, 0);
  return { maxDepth, descendants };
}

/** Set how many levels below `nodeId` are expanded:
 *  - `0`: collapse `nodeId` itself (keeping inner fold states intact, MindManager "Collapse topic").
 *  - `1..N`: expand `nodeId` and descendants at depth `< levels`; collapse descendants at depth
 *    `=== levels` that have children.
 *  - `Infinity`: expand `nodeId` and every descendant under it.
 *  Returns `{ doc }` unchanged (same reference) when no fold state changes. */
export function expandBranchToLevel(doc: MindMapDoc, nodeId: string, levels: number): OpResult {
  const existing = findAnyNode(doc, nodeId);
  if (!existing || existing.children.length === 0) return { doc };
  const next = structuredClone(doc);
  const target = findAnyNode(next, nodeId);
  if (!target) return { doc };
  let changed = false;

  const setFold = (n: MapNode, collapsed: boolean): void => {
    if (Boolean(n.collapsed) !== collapsed) {
      n.collapsed = collapsed;
      changed = true;
    }
  };

  if (levels <= 0) {
    setFold(target, true);
  } else if (!Number.isFinite(levels)) {
    const walkAll = (n: MapNode): void => {
      if (n.children.length > 0) setFold(n, false);
      for (const ch of n.children) walkAll(ch);
    };
    walkAll(target);
  } else {
    const walk = (n: MapNode, depth: number): void => {
      if (n.children.length === 0) return;
      if (depth < levels) {
        setFold(n, false);
        for (const ch of n.children) walk(ch, depth + 1);
      } else if (depth === levels) {
        setFold(n, true);
      }
    };
    walk(target, 0);
  }

  return changed ? { doc: next } : { doc };
}

/** Reveal one more folded level below `nodeId` (MindManager "Next level"):
 *  - If `nodeId` itself is collapsed, expands exactly 1 level below it.
 *  - Otherwise finds the shallowest visible collapsed node(s) with children inside `nodeId`'s
 *    subtree, expands them, and folds their subtopic-bearing children so only 1 deeper level opens. */
export function expandNextLevel(doc: MindMapDoc, nodeId: string): OpResult {
  const existing = findAnyNode(doc, nodeId);
  if (!existing || existing.children.length === 0) return { doc };
  if (existing.collapsed) return expandBranchToLevel(doc, nodeId, 1);

  let minDepth = Number.POSITIVE_INFINITY;
  const findShallowest = (n: MapNode, depth: number): void => {
    if (n.children.length === 0) return;
    if (n.collapsed) {
      if (depth < minDepth) minDepth = depth;
      return;
    }
    for (const ch of n.children) findShallowest(ch, depth + 1);
  };
  findShallowest(existing, 0);
  if (!Number.isFinite(minDepth)) return { doc };

  const next = structuredClone(doc);
  const target = findAnyNode(next, nodeId);
  if (!target) return { doc };
  let changed = false;

  const openAtDepth = (n: MapNode, depth: number): void => {
    if (n.children.length === 0) return;
    if (n.collapsed) {
      if (depth === minDepth) {
        n.collapsed = false;
        changed = true;
        for (const ch of n.children) {
          if (ch.children.length > 0 && !ch.collapsed) {
            ch.collapsed = true;
          }
        }
      }
      return;
    }
    for (const ch of n.children) openAtDepth(ch, depth + 1);
  };
  openAtDepth(target, 0);
  return changed ? { doc: next } : { doc };
}

/** Collapse `nodeId` AND every descendant with children (MindManager "Collapse branch", Shift+Alt+,)
 *  so sub-branches stay neatly folded when `nodeId` is later reopened. */
export function collapseBranchDeep(doc: MindMapDoc, nodeId: string): OpResult {
  const existing = findAnyNode(doc, nodeId);
  if (!existing || existing.children.length === 0) return { doc };
  const next = structuredClone(doc);
  const target = findAnyNode(next, nodeId);
  if (!target) return { doc };
  let changed = false;

  const walk = (n: MapNode): void => {
    if (n.children.length > 0) {
      if (!n.collapsed) {
        n.collapsed = true;
        changed = true;
      }
      for (const ch of n.children) walk(ch);
    }
  };
  walk(target);
  return changed ? { doc: next } : { doc };
}
