import type { MapNode } from "../model/types";

// A cross-map branch clipboard, backed by localStorage so copied branches survive switching maps
// (and a reload). That persistence is what makes "copy here, paste in another map" work — and lets
// you assemble a roll-up by pasting branches from several library maps into one. Holds one OR MORE
// subtrees (a multi-selection copies them all); each copy overwrites the previous one.

const KEY = "mindmap-branch-clipboard";

// Tracks whether the most recent clipboard action happened inside Mindloom (so Ctrl/⌘+V pastes the
// lossless branch subtree even if the browser blocked navigator.clipboard.writeText, while still
// letting external text/URLs copied in another app take precedence after a window blur).
let localCopyFresh = false;
let lastClipboardText: string | null = null;

/** Minimal tab-indented outline for the OS clipboard so copied Mindloom branches also paste cleanly
 *  into external apps AND can be recognised when pasting back into Mindloom. */
export function branchesPlainText(nodes: readonly MapNode[]): string {
  const lines: string[] = [];
  const walk = (n: MapNode, depth: number) => {
    lines.push(`${"\t".repeat(depth)}${n.topic}`);
    for (const c of n.children) walk(c, depth + 1);
  };
  for (const n of nodes) walk(n, 0);
  return lines.join("\n");
}

// Minimal shape guard: a node has a string id + topic and a children array.
function isNode(n: unknown): n is MapNode {
  return (
    !!n &&
    typeof (n as MapNode).id === "string" &&
    typeof (n as MapNode).topic === "string" &&
    Array.isArray((n as MapNode).children)
  );
}

/** Store one or more copied/cut subtrees (overwriting any previous copy). Best-effort also syncs a
 *  plain-text outline to the OS clipboard so Ctrl/⌘+V works both inside Mindloom and in external apps. */
export function setBranches(nodes: MapNode[]): void {
  const text = nodes.length > 0 ? branchesPlainText(nodes) : null;
  lastClipboardText = text;
  localCopyFresh = nodes.length > 0;
  try {
    localStorage.setItem(KEY, JSON.stringify(nodes));
  } catch {
    // storage full or unavailable (e.g. private mode) — copy is best-effort
  }
  if (text && typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      void navigator.clipboard.writeText(text).catch(() => {});
    } catch {
      // clipboard API unavailable or permission denied — localStorage copy still works
    }
  }
}

/** Store a single copied subtree (overwriting any previous copy). */
export function setBranch(node: MapNode): void {
  setBranches([node]);
}

/** Called when the window loses focus so a subsequent external copy in another app is never masked
 *  by a stale in-app branch clipboard on return. */
export function markBranchClipboardStale(): void {
  localCopyFresh = false;
}

/** Whether a plain Ctrl/⌘+V paste event carrying `osText` should paste the rich internal branch
 *  clipboard instead of parsing `osText` as external plain text. */
export function shouldPasteBranches(osText: string): boolean {
  if (getBranches().length === 0) return false;
  if (localCopyFresh) return true;
  const trimmed = osText.trim();
  if (!trimmed) return true;
  return lastClipboardText !== null && trimmed === lastClipboardText.trim();
}

/** Empty the branch clipboard (the Settings "clear branch clipboard" action). */
export function clearBranch(): void {
  localCopyFresh = false;
  lastClipboardText = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // best-effort
  }
}

/** Read the copied subtrees (empty when the clipboard is empty / unreadable). Back-compatible with the
 *  old single-node format (an object rather than an array). */
export function getBranches(): MapNode[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : [parsed]; // back-compat: old single-node payloads
    return arr.filter(isNode);
  } catch {
    return [];
  }
}

/** Read the first copied subtree, or null if the clipboard is empty / unreadable / malformed. */
export function getBranch(): MapNode | null {
  return getBranches()[0] ?? null;
}
