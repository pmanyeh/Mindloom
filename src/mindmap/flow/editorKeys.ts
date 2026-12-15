// Keyboard routing for the inline topic editor (the contentEditable in TopicNode). Extracted from the
// node so the decision — "what does this keystroke mean?" — is a pure, unit-tested function with one
// obvious place to add new branches (e.g. the slash-command menu). The DOM side effects (applying a
// format, reading innerHTML) stay in the caller's action callbacks; this function only decides.

/** The minimal keyboard-event shape this router needs (a real React/DOM KeyboardEvent satisfies it). */
export interface EditorKeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  preventDefault: () => void;
}

/** Side-effecting actions the editor can take, supplied by TopicNode (kept out of this pure router). */
export interface EditorKeyActions {
  /** Apply an inline format to the contentEditable's selection (Ctrl/Cmd + B/I/U). The tag names are
   *  the semantic ones richTextCommands emits, not the old execCommand verbs. */
  format: (tag: "b" | "i" | "u") => void;
  /** Commit the current text edit and exit edit mode (Enter). */
  commit: () => void;
  /** Insert a line break inside the topic text (Shift+Enter). */
  insertNewline: () => void;
  /** Commit the current text edit and add a child topic (Insert). */
  commitAndAddChild: () => void;
  /** Leave edit mode, keeping/reverting per the editor's own rules (Escape). */
  cancel: () => void;
}

/** Route a keydown in the inline topic editor to an action. Returns true when the key was handled (and
 *  default prevented), false when it should fall through to normal text entry. Pure aside from calling
 *  the supplied actions + `preventDefault`. */
export function handleEditorKeyDown(e: EditorKeyEvent, actions: EditorKeyActions): boolean {
  // Never hijack IME composition confirmation/cancellation keys.
  if (e.isComposing) return false;
  // Inline formatting: Ctrl/Cmd + B / I / U. The key letter IS the semantic tag.
  if ((e.ctrlKey || e.metaKey) && /^[biu]$/i.test(e.key)) {
    e.preventDefault();
    actions.format(e.key.toLowerCase() as "b" | "i" | "u");
    return true;
  }
  if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    if (e.shiftKey) actions.insertNewline();
    else actions.commit();
    return true;
  }
  if (e.key === "Insert" && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
    e.preventDefault();
    actions.commitAndAddChild();
    return true;
  }
  // Tab / Shift+Tab while editing: consume so browser focus stays inside the editor (MM-BEH-001).
  if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    return true;
  }
  if (e.key === "Escape") {
    e.preventDefault();
    actions.cancel();
    return true;
  }
  return false;
}
