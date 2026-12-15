# MM-BEH-001 — Observations

- **Session**: `SESSION-20261207-01`
- **Build**: MindManager `20.1.231 (64-bit)`, `2020-01-24`, Windows 11, `zh-CN` UI, English half-width input
- **Repeatability**: Single trial (`T1`) per case. Repeatability across 2+ independent trials is **not yet established**; per protocol, items cannot be promoted to `VERIFIED` until a second trial and dual-end verification complete.
- **Confidence**: `MEDIUM` (internally coherent single-trial observation on a confirmed build; pending T2 repeatability and edge-case checks listed below).

## Observed Results (`T1`)

| Case | Observed Result |
|---|---|
| **Q1-1a** (`Root` selected, `Enter`) | Creates a child topic (next level) with default topic label; the new child becomes selected (not yet showing a text caret; typing immediately replaces the default text). |
| **Q1-1b** (`Root` selected, `Tab`) | Navigates selection to `A` (does **not** create a child). |
| **Q1-2a** (`A` selected, `Enter`) | Creates a sibling topic at the same level **below `A`** with default topic label; the new node becomes selected (ready to type-to-replace, no inline text caret yet). |
| **Q1-2b** (`A` selected, `Tab`) | Navigates selection to `A1` (does **not** create a child). |
| **Q1-3a** (editing `A` → `A-edit`, `Enter`) | Commits text update only and exits text edit mode (stays selected on `A`; does **not** create another topic). |
| **Q1-3b** (editing `A` → `A-edit`, `Tab`) | No change (remains in text edit mode). |
| **Q1-4a** (new untyped topic, `Enter`) | Creates another sibling topic (consistent with new topic starting in selected state, not text-edit mode). |
| **Q1-4b** (new topic typed `X`, `Enter`) | Commits `X` only and stays selected on `X` (does **not** create another topic). |
| **Q1-4c** (new topic typed `X`, `Tab`) | Remains in text input state (no change). |
| **Q2-1** (`A` selected, `Shift+Enter`) | Creates a sibling topic at the same level **above `A`**. |
| **Q2-1** (`A` selected, `Shift+Tab`) | Selects the topic above `A` if one exists; otherwise moves selection up to parent (`Root`). Does **not** outdent. |
| **Q2-1** (`A` selected, `Insert`) | Creates a child topic at the next level under `A`. |
| **Q2-1** (`A` selected, `Ctrl+Enter`) | Creates a child topic at the next level under `A`. |
| **Q2-2** (editing, `Shift+Enter`) | Inserts a line break within the topic text. |
| **Q2-2** (editing, `Shift+Tab`) | No effect (remains in editing). |
| **Q2-2** (editing, `Insert`) | Commits current text edit, then creates a child topic at the next level. |
| **Q3-1a** (`A` selected, `F2`) | Enters edit mode with all topic text selected. |
| **Q3-1b** (`A` double-click) | Enters edit mode with all topic text selected. |
| **Q3-2a** (editing `A` → `A-temp`, `Escape`) | Reverts text to `A`; selection remains on `A`. |
| **Q3-2b** (editing `A` → `A-temp`, blank click `blur`) | Commits and keeps `A-temp`; selection clears (no topic selected). |
| **Q3-3a** (new untyped topic, `Escape`) | Keeps the newly created topic (with default text); selection remains on the newly created topic. |
| **Q3-3b** (new topic typed `NewText`, `Escape`) | Keeps the newly created topic, reverts text to default topic label; selection remains on the newly created topic. |
| **Q3-3c** (new topic typed `NewText`, blank click `blur`) | Commits and keeps `NewText`; selection clears (no topic selected). |
| **Q6-1a** (select `A` → create → type `X` → `Enter` → 1st `Ctrl+Z`) | Undoes only the text edit (`X` reverts to default label); selection remains on the newly created topic. |
| **Q6-1a** (continued → 2nd `Ctrl+Z`) | Removes the newly created topic and returns selection to `A`. |
| **Q6-1b** (after 1st `Ctrl+Z` → `Ctrl+Y` vs `Ctrl+Shift+Z`) | `Ctrl+Y` restores `X` with selection on that topic. `Ctrl+Shift+Z` has **no Redo effect** on MindManager 20.1.231 Windows. |
| **Q6-2** (edit `A` → `A2` → `Enter` → 1st `Ctrl+Z`) | Reverts text to `A`; selection remains on `A`. |

## Evidence & Publication Review

- **Evidence**: Operator manual trial log (`SESSION-20261207-01`) + visual build confirmation (`20.1.231 (64-bit)`, `2020-01-24`, `zh-CN`).
- **Publication review**: **PASS** — text-only sanitized evidence. License key and raw About screenshot are strictly excluded.

## Open Questions

1. **Repeatability (`T2`)**: Run a second independent trial to confirm repeatability before promoting status from `IMPLEMENTED` to `VERIFIED`.
2. **Tab / Shift+Tab edge cases**: Exact target when pressing `Tab` on leaf `A1` or final node `B`, and `Shift+Tab` on `B` when preceding sibling `A` has expanded children (`A1` vs `A`).
3. **`Shift+Enter` on `Root`**: Behavior when `Root` is selected (not tested in `T1`).
4. **IME interaction**: Chinese IME (`zh-TW` / `zh-CN`) composition `Enter` / `Escape` handling.
5. **Inline `Insert` Undo**: Whether editing text then pressing `Insert` produces 1 or 2 Undo steps.
