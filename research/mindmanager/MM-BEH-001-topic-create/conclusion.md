# MM-BEH-001 — Comparison, Gap & Adaptation Conclusion

## MindMap Studio Current Baseline (pre-P4-B1, commit `ce8b8ac`)

Verified from `src/mindmap/flow/keyIntent.ts`, `src/mindmap/flow/editorKeys.ts`, `src/mindmap/flow/ops.ts`, `src/mindmap/flow/TopicNode.tsx`, and `src/mindmap/FlowMindMap.tsx`:

- Creating a topic (`Enter` / `Tab` / `Ctrl+Enter`) creates an empty `topic: ""` node and immediately enters inline edit mode (`editingId`), setting `justAddedRef`.
- Canvas `Tab` = `addChild`, `Shift+Tab` = `outdent`, `Insert` = unbound, `Shift+Enter` = undistinguished from `Enter` (`addSibling`).
- Inline editor `Enter` = `commitAndAdd("sibling")`, `Tab` = `commitAndAdd("child")`, `Shift+Enter` = undistinguished from `Enter`, `Insert` = unhandled.
- Inline `Escape` on a newly created topic discards it if empty, or **commits** typed text instead of reverting to default text.

## Gap Summary

| Area | Gap | Classification |
|---|---|---|
| `Root` + `Enter` → child; `A` + `Enter` → sibling below; `Ctrl+Enter` → child | Matches | `SAME` |
| `F2` / double-click → select-all inline edit; existing `Escape` → revert; `blur` → commit & clear selection; existing edit `Ctrl+Z` → revert & keep selection | Matches (guard unmount `blur` race on `Escape`) | `SAME` (harden) |
| **1. New topic initial state** | MindManager creates node with default label (`Main Topic` / `Subtopic`) in **selected** state (type-to-replace); MindMap Studio forces immediate inline edit with `""` | `DIFF` |
| **2. Inline `Enter` & `Shift+Enter`** | MindManager: inline `Enter` = commit only (stay selected); inline `Shift+Enter` = line break; canvas `Shift+Enter` = sibling above | `DIFF` |
| **3. `Insert` / `Ctrl+Enter` vs `Tab` / `Shift+Tab`** | MindManager: `Insert` (canvas & editing) and `Ctrl+Enter` (canvas) = add child; canvas `Tab` / `Shift+Tab` = tree navigation; inline `Tab` / `Shift+Tab` = no-op | `DIFF` |
| **4. New topic `Escape`** | MindManager keeps node and reverts typed text to default label; MindMap Studio discarded empty or committed typed text | `DIFF` |
| **5. Undo/Redo boundary** | MindManager separates create (step 1) and text edit (step 2), matching the selected-first model naturally; MindManager 20.1.231 Windows binds `Ctrl+Y` for Redo (Mindloom keeps `Ctrl+Y` and cross-platform `Ctrl/⌘+Shift+Z` non-conflicting alias) | `DIFF` (resolved by #1) |

## Smallest Adaptation Implemented in Batch P4-B1

Authorized by user on 2026-12-08 (`feature/p4-b1-topic-create-focus`):

1. `src/mindmap/flow/ops.ts`: Add optional `topic` parameter to `addChild` / `addSibling`, add `addSiblingBefore`, and add pure visible-tree `nextTabSelectionId(doc, id, backward)`.
2. `src/mindmap/flow/keyIntent.ts` & `src/mindmap/flow/viewOnly.ts`: Bind `Shift+Enter` → `addSiblingBefore`, `Insert` → `addChild`, `Tab` / `Shift+Tab` → `tabNav` (read-only safe in View mode); keep `Alt+Shift+←/→` for outdent/indent and `Ctrl/⌘+Enter` for `addChild`.
3. `src/mindmap/flow/editorKeys.ts`: Guard IME `isComposing`; bind `Enter` → `commit`, `Shift+Enter` → `insertNewline`, `Insert` → `commitAndAddChild`, `Tab` / `Shift+Tab` → consume no-op, `Escape` → `cancel`.
4. `src/mindmap/flow/TopicNode.tsx` & `src/io/richText.ts`: Wire `commit`, `insertNewline`, `commitAndAddChild`, and `<br>` → `\n` preservation in `richToPlain`.
5. `src/mindmap/FlowMindMap.tsx`, `src/mindmap/flow/messages.ts`, `src/shortcuts.ts`, `src/mindmap/flow/CanvasOverlays.tsx`, `src/components/FirstRunCard.tsx`: Keyboard topic creation populates default label (`Main Topic` / `Subtopic`) in selected state (not inline edit), suppresses stray unmount `blur` on `Escape`/`Enter`, and keeps UI shortcut hints in sync.

## Acceptance Cases (Given / When / Then)

- **AC-1 (Create selected, not editing)**: Given `Root` or `A` selected, when pressing `Enter` / `Shift+Enter` / `Insert` / `Ctrl+Enter`, then a node with default label (`Main Topic` / `Subtopic`) is created in the observed position and selected without entering inline edit; pressing `Enter` again immediately adds another sibling.
- **AC-2 (Type-to-replace + Enter commits only)**: Given a newly created selected topic, when typing `X` then `Enter`, then `X` is committed, edit mode exits, selection stays on `X`, and no extra node is created.
- **AC-3 (Shift+Enter multiline)**: Given a topic in inline edit, when pressing `Shift+Enter` and typing a second line then `Enter`, then both `topic` (with `\n`) and `topicRich` (with `<br>`) preserve the line break.
- **AC-4 (Tab / Shift+Tab navigation + inline Tab no-op)**: Given `Root → [A → [A1], B]`, canvas `Tab` steps `Root → A → A1`, `Shift+Tab` steps `A → Root`; while inline editing, `Tab` and `Shift+Tab` prevent default and leave edit state unchanged.
- **AC-5 (Escape & blur)**: Pressing `Escape` while editing existing `A` (`A-temp`) or newly created (`NewText`) reverts to committed/default text and keeps selection on that node; clicking blank canvas commits text and clears selection.
- **AC-6 (Two-step Undo / Redo)**: Selecting `A` → `Enter` → type `X` → `Enter` → 1st `Ctrl+Z` reverts `X` to default label keeping new node selected → 2nd `Ctrl+Z` removes new node restoring selection to `A`; `Ctrl+Y` after 1st `Ctrl+Z` restores `X` with selection on the new node.
- **AC-7 (IME & Data Safety)**: `isComposing` events do not trigger `Enter`/`Escape`/`Insert` editor actions; native JSON serialization preserves multiline topics and existing IDs/unrelated branches untouched.
