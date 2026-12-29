import { type RefObject, useEffect } from "react";
import { t } from "../i18n";
import { fileToMapImage } from "../io/image";
import { parsePaste } from "../io/pasteTable";
import type { MindMapHandle } from "../mindmap";
import {
  getBranches,
  markBranchClipboardStale,
  shouldPasteBranches,
} from "../store/branchClipboard";
import { isEditableElement } from "../ui";

// Smart Ctrl/⌘+V on the canvas (not while focused in a text field / note editor, where ordinary paste
// wins). Routes by what's on the clipboard:
//   • an image → the selected topic's picture (the node-image pipeline);
//   • copied/cut Mindloom branches (from Ctrl/⌘+C / Ctrl/⌘+X / context menu) → grafted losslessly
//     under the selection with all children, styles, notes, markers, and tasks intact;
//   • otherwise external plain text → parsed into topics and grafted UNDER the selection (a single
//     http(s) URL becomes one linked topic; an outline / bullet list / table becomes a subtree).
// Ctrl/⌘+Shift+V also remains available to force-paste the internal branch clipboard.

export function useClipboardImagePaste(
  enabled: boolean,
  mapRef: RefObject<MindMapHandle | null>,
  showHint: (message: string) => void,
): void {
  useEffect(() => {
    if (!enabled) return;
    const onPaste = (e: ClipboardEvent) => {
      if (isEditableElement(document.activeElement)) return;
      const data = e.clipboardData;
      if (!data) return;
      // Image first (a screenshot / copied picture): paste as a new image child topic under the selection
      // (MindManager-style, consistent with pasting text or copied branches, so repeated Ctrl+V adds
      // sibling image children without overwriting the parent topic).
      const item = [...(data.items ?? [])].find((i) => i.type.startsWith("image/"));
      const file = item?.getAsFile();
      if (file) {
        e.preventDefault();
        (async () => {
          try {
            const image = await fileToMapImage(file);
            const ok = mapRef.current?.addSubtreeToSelected([
              { id: "img", topic: "", image, children: [] },
            ]);
            showHint(ok ? t("app.imagePastedOntoTheSelected") : t("app.selectATopicFirstThen"));
          } catch (err) {
            showHint(err instanceof Error ? err.message : t("app.couldnTPasteThatImage"));
          }
        })();
        return;
      }
      const text = data.getData("text/plain");
      // Internal Mindloom branch clipboard (Ctrl/⌘+C / Ctrl/⌘+X) takes priority when fresh or when
      // the OS clipboard still holds the same outline text Mindloom wrote on copy/cut.
      if (shouldPasteBranches(text)) {
        const clips = getBranches();
        if (clips.length > 0) {
          e.preventDefault();
          const ok = mapRef.current?.addSubtreeToSelected(clips);
          if (!ok) {
            showHint(t("app.selectATopicFirstTo"));
            return;
          }
          const n = clips.reduce((s, node) => s + 1 + countKids(node.children), 0);
          showHint(t("hint.pastedTopics", { n }));
          return;
        }
      }
      // Otherwise, external plain text → topics under the selection (URL → linked topic; outline → subtree).
      if (!text.trim()) return;
      const forest = parsePaste(text);
      if (forest.length === 0) return;
      e.preventDefault();
      const ok = mapRef.current?.addSubtreeToSelected(forest);
      if (!ok) {
        showHint(t("app.selectATopicFirstTo"));
        return;
      }
      const n = forest.reduce((s, node) => s + 1 + countKids(node.children), 0);
      showHint(t("hint.pastedTopics", { n }));
    };
    window.addEventListener("paste", onPaste);
    window.addEventListener("blur", markBranchClipboardStale);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("blur", markBranchClipboardStale);
    };
  }, [enabled, mapRef, showHint]);
}

function countKids(nodes: { children: { children: unknown[] }[] }[]): number {
  return nodes.reduce((s, n) => s + 1 + countKids(n.children as never), 0);
}
