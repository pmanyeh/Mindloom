import type { Callout, MapNode, NodeStyle, TaskInfo } from "../../model/types";
import { markBranchClipboardStale } from "../../store/branchClipboard";

// Cross-map callout clipboard kept inside the lazy FlowMindMap chunk (0 bytes on first load).
// Backed by localStorage so a copied/cut callout (including its child subtopics and nested
// callouts) can be pasted onto another topic in the same map or across maps, while yielding
// cleanly to newer branch copies or external clipboard text.

const KEY = "mindmap-callout-clipboard";

export interface CopiedCallout {
  text: string;
  color?: string;
  children?: MapNode[];
  collapsed?: boolean;
  callouts?: Callout[];
  topicRich?: string;
  note?: string;
  hyperlink?: string;
  hyperlinks?: string[];
  icons?: string[];
  tags?: string[];
  style?: NodeStyle;
  task?: TaskInfo;
  side?: "left" | "right";
}

let localCopyFresh = false;
let lastClipboardText: string | null = null;

function isCopiedCallout(v: unknown): v is CopiedCallout {
  return !!v && typeof (v as CopiedCallout).text === "string";
}

const CALLOUT_COPY_KEYS = [
  "color",
  "children",
  "collapsed",
  "callouts",
  "topicRich",
  "note",
  "hyperlink",
  "hyperlinks",
  "icons",
  "tags",
  "style",
  "task",
  "side",
] as const;

/** Store a copied or cut callout (text + optional colour override + optional subtree/metadata)
 *  and sync plain text best-effort. */
export function setCopiedCallout(
  callout: Pick<Callout, "text" | "color"> & Partial<Omit<CopiedCallout, "text" | "color">>,
): void {
  const payload: CopiedCallout = { text: callout.text };
  const dst = payload as unknown as Record<string, unknown>;
  const src = callout as unknown as Record<string, unknown>;
  for (const key of CALLOUT_COPY_KEYS) {
    const val = src[key];
    if (val !== undefined && (!Array.isArray(val) || val.length > 0)) {
      dst[key] = structuredClone(val);
    }
  }
  localCopyFresh = true;
  lastClipboardText = payload.text;
  // A newer callout copy/cut supersedes any earlier branch copy for Ctrl/⌘+V.
  markBranchClipboardStale();
  try {
    localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    // storage full or unavailable (e.g. private mode) — copy is best-effort
  }
  if (payload.text && typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      void navigator.clipboard.writeText(payload.text).catch(() => {});
    } catch {
      // clipboard API unavailable or permission denied — localStorage copy still works
    }
  }
}

/** Read the stored callout payload, or null when empty / unreadable. */
export function getCopiedCallout(): CopiedCallout | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isCopiedCallout(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** True when a callout copy/cut is the freshest in-app clipboard operation (for Ctrl/⌘+V UI hints). */
export function isCalloutClipboardFresh(): boolean {
  return localCopyFresh && getCopiedCallout() !== null;
}

/** Called on window blur so external text copied in another app can take precedence on return. */
export function markCalloutClipboardStale(): void {
  localCopyFresh = false;
}

/** Called whenever a branch is copied/cut so Ctrl/⌘+V routes to the newer branch clipboard instead. */
export function invalidateCalloutPaste(): void {
  localCopyFresh = false;
  lastClipboardText = null;
}

/** Whether a Ctrl/⌘+V paste event carrying `osText` should paste the internal callout clipboard. */
export function shouldPasteCallout(osText: string): boolean {
  if (!getCopiedCallout()) return false;
  if (localCopyFresh) return true;
  if (lastClipboardText === null) return false;
  const trimmed = osText.trim();
  if (!trimmed) return true;
  return trimmed === lastClipboardText.trim();
}
