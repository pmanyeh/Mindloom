// The canvas keydown handler, split into a PURE key→intent mapping (this file) + the listener wiring +
// dispatch (FlowMindMap). Same keys, same guards as before — but now unit-testable without a DOM.

export type KeyIntent =
  | { kind: "clearLinking" }
  | { kind: "clearDropTarget" }
  | { kind: "undo" }
  | { kind: "redo" }
  | { kind: "addChild"; id: string }
  | { kind: "addSibling"; id: string }
  | { kind: "addSiblingBefore"; id: string }
  | { kind: "tabNav"; id: string; backward: boolean }
  | { kind: "outdent"; id: string }
  | { kind: "indent"; id: string }
  | { kind: "moveUp"; id: string }
  | { kind: "moveDown"; id: string }
  | { kind: "delete"; id: string }
  | { kind: "navBack" }
  | { kind: "openNote"; id: string }
  | { kind: "rename"; id: string }
  | { kind: "typeEdit"; id: string; seed: string }
  | { kind: "selectDir"; id: string; dir: "up" | "down" | "left" | "right" }
  | { kind: "cutBranch"; id: string }
  | { kind: "copyBranch"; id: string }
  | { kind: "duplicateBranch"; id: string }
  | { kind: "pasteAlternate"; id: string }
  | { kind: "pasteNextSibling"; id: string }
  | { kind: "startLinking"; id: string }
  | { kind: "completeLink"; id: string }
  | { kind: "nudge"; id: string; dir: "up" | "down" | "left" | "right" }
  | { kind: "setPriority"; id: string; level: number }
  | { kind: "expandLevel"; id: string; levels: number }
  | { kind: "collapseBranch"; id: string }
  | { kind: "zoomIn" }
  | { kind: "zoomOut" }
  | { kind: "zoomReset" }
  | null;

export interface KeyState {
  /** A node is being inline-edited (typing should go to the editor, not trigger shortcuts). */
  editing: boolean;
  /** The selected (anchor) node id, or null. */
  selectedId: string | null;
  /** A relationship link is being drawn (Escape cancels it). */
  linking: boolean;
  /** The map is in free-canvas (freeform) mode, where nodes carry manual positions — enables the
   *  Ctrl/⌘+arrow keyboard nudge (a non-drag way to reposition, for WCAG 2.5.7). */
  freeform: boolean;
  /** Running as an installed PWA (standalone). Gates browser-reserved shortcuts like Ctrl/⌘+T, which
   *  only reach the page in standalone mode (a normal tab hands them to the browser). */
  pwa: boolean;
}

/** The minimal event shape keyIntent reads (a real KeyboardEvent satisfies it; tests pass a literal). */
export interface KeyEventLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
  target: { tagName?: string; isContentEditable?: boolean } | null;
}

const FIELD = /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/;

/** Map a keydown to the editor intent it triggers (or null for "ignore"). All `kind`s except the two
 *  `clear*` ones are dispatched with preventDefault by the caller. Order matters: Escape is handled
 *  before the inline-editing guard (it must still clear a stray drag indicator while editing). */
export function keyIntent(e: KeyEventLike, state: KeyState): KeyIntent {
  if (e.isComposing) return null;
  if (e.key === "Escape" && state.linking) return { kind: "clearLinking" };
  if (e.key === "Escape") return { kind: "clearDropTarget" };
  if (state.editing) return null;
  const t = e.target;
  if (t && (t.isContentEditable || (t.tagName ? FIELD.test(t.tagName) : false))) return null;
  // Undo/redo work regardless of selection.
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")
    return e.shiftKey ? { kind: "redo" } : { kind: "undo" };
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") return { kind: "redo" };
  // Keyboard zoom (Ctrl/⌘ + / − / 0) — selection-free, like undo/redo. Claims the browser's own
  // page-zoom bindings while the canvas has focus (the dispatcher preventDefaults). "=" is the
  // unshifted plus key on most layouts, so accept it (and the shifted "+") for zoom-in.
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "+" || e.key === "="))
    return { kind: "zoomIn" };
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === "-") return { kind: "zoomOut" };
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === "0")
    return { kind: "zoomReset" };
  // Backspace returns to the previously focused topic (observed MindManager 20.1.231, MM-BEH-002),
  // rather than deleting the selected branch; Delete deletes. Works even if selection was cleared.
  if (e.key === "Backspace" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey)
    return { kind: "navBack" };
  const id = state.selectedId;
  if (!id) return null;
  // While drawing a relationship, Enter links the source to the currently-selected target (Esc cancels,
  // handled above). Keyboard parity for the mouse "click a target to finish" step.
  if (state.linking && e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.shiftKey)
    return { kind: "completeLink", id };
  // Reorder among siblings (Ctrl/⌘+Shift+↑/↓) and promote/demote (Alt+Shift+←/→) — MindManager-style
  // restructuring without the mouse. Checked before the single-char type-edit guard (arrows are multi-char).
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "ArrowUp") return { kind: "moveUp", id };
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "ArrowDown")
    return { kind: "moveDown", id };
  if (e.altKey && e.shiftKey && e.key === "ArrowLeft") return { kind: "outdent", id };
  if (e.altKey && e.shiftKey && e.key === "ArrowRight") return { kind: "indent", id };
  // MindManager Expand Levels: Shift+Alt+0..9 shows 0..9 levels below the selected topic;
  // Shift+Alt+. shows all levels; Shift+Alt+, collapses the whole branch deeply.
  if (e.shiftKey && e.altKey && !e.ctrlKey && !e.metaKey) {
    const digit = e.code?.match(/^Digit([0-9])$/)?.[1] ?? (/^[0-9]$/.test(e.key) ? e.key : null);
    if (digit !== null) return { kind: "expandLevel", id, levels: Number(digit) };
    if (e.code === "Period" || e.key === "." || e.key === ">")
      return { kind: "expandLevel", id, levels: Number.POSITIVE_INFINITY };
    if (e.code === "Comma" || e.key === "," || e.key === "<") return { kind: "collapseBranch", id };
  }
  // Branch & callout clipboard (MindManager parity):
  //   • Ctrl/⌘+X / C / D: cut, copy, duplicate-as-sibling.
  //   • Ctrl/⌘+V: flows to window paste handler (branch→topic, callout→callout, image/text).
  //   • Ctrl/⌘+Shift+V: paste as the alternate kind (branch→callout, callout→topic).
  //   • Ctrl/⌘+Alt+V: paste as the next sibling below the selected topic.
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "x")
    return { kind: "cutBranch", id };
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "c")
    return { kind: "copyBranch", id };
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "d")
    return { kind: "duplicateBranch", id };
  const isV = e.code === "KeyV" || e.key.toLowerCase() === "v";
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && isV)
    return { kind: "pasteAlternate", id };
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.altKey && isV)
    return { kind: "pasteNextSibling", id };
  // Start drawing a relationship from the selected topic — keyboard parity for the mouse "Link to…"
  // menu + drag grip. Ctrl/⌘+Shift+L, then arrow to a target and Enter to complete (Esc cancels).
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "l")
    return { kind: "startLinking", id };
  // Set the selected topic's priority (MindManager's Ctrl+Shift+1..9 — 1 = highest, 9 = lowest).
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && /^[1-9]$/.test(e.key))
    return { kind: "setPriority", id, level: Number(e.key) };
  // Free-canvas mode: Ctrl/⌘+arrow nudges the selected node's position by a step (a keyboard / non-drag
  // alternative to drag-positioning — WCAG 2.5.7). Only in freeform; the auto-layouts ignore node.pos.
  if (state.freeform && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
    if (e.key === "ArrowUp") return { kind: "nudge", id, dir: "up" };
    if (e.key === "ArrowDown") return { kind: "nudge", id, dir: "down" };
    if (e.key === "ArrowLeft") return { kind: "nudge", id, dir: "left" };
    if (e.key === "ArrowRight") return { kind: "nudge", id, dir: "right" };
  }
  // Bare arrows move the selection through the tree (left=parent, right=child, up/down=siblings).
  if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
    if (e.key === "ArrowUp") return { kind: "selectDir", id, dir: "up" };
    if (e.key === "ArrowDown") return { kind: "selectDir", id, dir: "down" };
    if (e.key === "ArrowLeft") return { kind: "selectDir", id, dir: "left" };
    if (e.key === "ArrowRight") return { kind: "selectDir", id, dir: "right" };
  }
  if (e.key === "Enter" && !e.altKey) {
    if (e.ctrlKey || e.metaKey) return { kind: "addChild", id };
    return e.shiftKey ? { kind: "addSiblingBefore", id } : { kind: "addSibling", id };
  }
  if (e.key === "Insert" && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey)
    return { kind: "addChild", id };
  if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey)
    return { kind: "tabNav", id, backward: e.shiftKey };
  // Delete deletes the selected topic(s). Backspace is handled above as focus-back (MM-BEH-002).
  if (e.key === "Delete") return { kind: "delete", id };
  // Ctrl/⌘+T → open the selected topic's note. Only in the installed PWA: a normal browser tab
  // reserves Ctrl+T for "new tab" (the page can't intercept it), so we don't claim it there.
  if (state.pwa && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "t")
    return { kind: "openNote", id };
  if (e.key === "F2") return { kind: "rename", id };
  // Type-to-edit (MindManager-style): a single printable char starts editing with that char as the seed.
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)
    return { kind: "typeEdit", id, seed: e.key };
  return null;
}
