import { describe, expect, it, vi } from "vitest";
import {
  type EditorKeyActions,
  type EditorKeyEvent,
  handleEditorKeyDown,
} from "../src/mindmap/flow/editorKeys";

// Pins the inline topic-editor keyboard routing (extracted from TopicNode) so later branches — e.g. a
// slash-command menu — can't silently regress Enter/Tab/Escape/formatting.

const ev = (over: Partial<EditorKeyEvent>): EditorKeyEvent => ({
  key: "",
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  isComposing: false,
  preventDefault: vi.fn(),
  ...over,
});

const actions = (): EditorKeyActions & {
  format: ReturnType<typeof vi.fn>;
  commit: ReturnType<typeof vi.fn>;
  insertNewline: ReturnType<typeof vi.fn>;
  commitAndAddChild: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
} => ({
  format: vi.fn(),
  commit: vi.fn(),
  insertNewline: vi.fn(),
  commitAndAddChild: vi.fn(),
  cancel: vi.fn(),
});

describe("handleEditorKeyDown", () => {
  // The router now dispatches the SEMANTIC tag richTextCommands applies (b/i/u), not the old
  // execCommand verb (bold/italic/underline) — the key letter is itself the tag.
  it("maps Ctrl/Cmd + B / I / U to the matching format tag", () => {
    for (const [key, cmd] of [
      ["b", "b"],
      ["i", "i"],
      ["u", "u"],
    ] as const) {
      const a = actions();
      const e = ev({ key, ctrlKey: true });
      expect(handleEditorKeyDown(e, a)).toBe(true);
      expect(e.preventDefault).toHaveBeenCalled();
      expect(a.format).toHaveBeenCalledWith(cmd);
      // Cmd (metaKey) works too, and is case-insensitive.
      const a2 = actions();
      handleEditorKeyDown(ev({ key: key.toUpperCase(), metaKey: true }), a2);
      expect(a2.format).toHaveBeenCalledWith(cmd);
    }
  });

  it("commits on Enter, inserts a newline on Shift+Enter, and commits + adds child on Insert (MM-BEH-001)", () => {
    const a = actions();
    const enterEv = ev({ key: "Enter" });
    expect(handleEditorKeyDown(enterEv, a)).toBe(true);
    expect(enterEv.preventDefault).toHaveBeenCalled();
    expect(a.commit).toHaveBeenCalledTimes(1);
    expect(a.insertNewline).not.toHaveBeenCalled();
    expect(a.commitAndAddChild).not.toHaveBeenCalled();

    const b = actions();
    const shiftEnterEv = ev({ key: "Enter", shiftKey: true });
    expect(handleEditorKeyDown(shiftEnterEv, b)).toBe(true);
    expect(shiftEnterEv.preventDefault).toHaveBeenCalled();
    expect(b.insertNewline).toHaveBeenCalledTimes(1);
    expect(b.commit).not.toHaveBeenCalled();

    const c = actions();
    const insertEv = ev({ key: "Insert" });
    expect(handleEditorKeyDown(insertEv, c)).toBe(true);
    expect(insertEv.preventDefault).toHaveBeenCalled();
    expect(c.commitAndAddChild).toHaveBeenCalledTimes(1);
  });

  it("consumes Tab and Shift+Tab while editing without leaving edit mode (MM-BEH-001)", () => {
    for (const shiftKey of [false, true]) {
      const a = actions();
      const e = ev({ key: "Tab", shiftKey });
      expect(handleEditorKeyDown(e, a)).toBe(true);
      expect(e.preventDefault).toHaveBeenCalled();
      expect(a.commit).not.toHaveBeenCalled();
      expect(a.commitAndAddChild).not.toHaveBeenCalled();
      expect(a.cancel).not.toHaveBeenCalled();
    }
  });

  it("cancels on Escape", () => {
    const a = actions();
    const e = ev({ key: "Escape" });
    expect(handleEditorKeyDown(e, a)).toBe(true);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(a.cancel).toHaveBeenCalled();
  });

  it("ignores keys while IME composition is active", () => {
    for (const key of ["Enter", "Escape", "Insert", "Tab"]) {
      const a = actions();
      const e = ev({ key, isComposing: true });
      expect(handleEditorKeyDown(e, a)).toBe(false);
      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(a.commit).not.toHaveBeenCalled();
      expect(a.cancel).not.toHaveBeenCalled();
      expect(a.commitAndAddChild).not.toHaveBeenCalled();
    }
  });

  it("falls through (returns false, no preventDefault) for ordinary typing", () => {
    const a = actions();
    const e = ev({ key: "a" });
    expect(handleEditorKeyDown(e, a)).toBe(false);
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(a.format).not.toHaveBeenCalled();
    expect(a.commit).not.toHaveBeenCalled();
    expect(a.commitAndAddChild).not.toHaveBeenCalled();
    expect(a.cancel).not.toHaveBeenCalled();
  });

  it("does not treat a plain b/i/u (no modifier) as a format command", () => {
    const a = actions();
    expect(handleEditorKeyDown(ev({ key: "b" }), a)).toBe(false);
    expect(a.format).not.toHaveBeenCalled();
  });
});
