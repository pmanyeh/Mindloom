# MM-BEH-002 — Observations (Q4 Delete / Q5 Arrow Navigation / Area D Selection & Pan)

- **Session**: `SESSION-20261216-01`
- **Build**: MindManager `20.1.231 (64-bit)`, `2020-01-24`, Windows 11, `zh-CN` UI
- **Scope**: Delete focus (`Q4`), visual arrow-key navigation (`Q5`) on a two-sided default map (`Root` with right `[R1 (> R1a, R1b), R2]` and left `[L1 (> L1a, L1b), L2]`), and mouse marquee / pan / `Shift+Click` / `Ctrl+Click` selection (`Area D`).
- **Repeatability**: Single trial (`T1`) per case. Repeatability across 2+ independent trials is **not yet established**; per protocol, items remain `IMPLEMENTED` (not `VERIFIED`) until T2 repeatability and dual-end sign-off.
- **Confidence**: `MEDIUM` (internally coherent single-trial observation on a confirmed build).

## Observed Results (`T1`)

| Case | Observed Result in MindManager 20.1.231 | Mindloom Target / Decision |
|---|---|---|
| **Q4-1** (`[A, B, C]`, delete middle `B`) | Focus moves to **`C`** (next sibling below). | **Match** (and keep focus on the same visual half for side-pinned depth-1 mains). |
| **Q4-2** (`[A, B, C]`, delete last `C`) | Focus moves to **`B`** (previous sibling above). | **Match**. |
| **Q4-3** (delete only child `A1` under `A`) | Focus moves to **`A`** (parent). | **Match**. |
| **Q4-4** (selected non-editing topic, `Backspace`) | Returns focus to the **previous focused topic** (does **not** delete the topic). | **Match** (`Backspace` → `navBack` focus history; `Delete` deletes). |
| **Q5-1** (`Root` selected, `→` / `←`) | `→` selects first right-side main topic; `←` selects first left-side main topic. | **Match**. |
| **Q5-2** (left-side `L1` selected, `→` / `←`) | Visual direction: `→` returns inward to `Root`; `←` moves outward to first child (`L1a`). | **Match** (layout-aware visual directions across two-sided, single-sided, and org-chart). |
| **Q5-3** (collapsed `R1` with children, outward `→`) | Auto-expands `R1` and selects its first child (`R1a`). | **Match** (symmetric for left-side `←` on collapsed `L1`). |
| **Q5-4** (bottom child `R1b` of `R1`, `↓`) | Crosses branch to `R2`'s subtopics. | **Deliberate Mindloom UX refinement (owner-approved)**: jump to the next/previous same-side branch at the **same open depth** (first open node for `↓`, last for `↑`); if that branch has no open node at that depth, step up one level until found (e.g., `R2`). |
| **Q5-5** (left-side `L1`, `↑` / `↓`) | Moves vertically on the left side only — never jumps across to the right side without passing through `Root`. | **Match** (strictly isolated per visual half). |
| **D-1** (empty canvas left-drag / right-drag) | Left-drag = rubber-band marquee select; Right-drag = pan canvas. | **Match** (`selectionOnDrag`, `panOnDrag={[1, 2]}`, Space+left-drag retained; right-drag >4px suppresses trailing context menu while clean right-click still opens it). |
| **D-2** (`[A, B, C, D]`, click `A` then `Shift+Click C` vs `Ctrl+Click C`) | `Shift+Click` selects contiguous range `[A, B, C]`; `Ctrl+Click` toggles only `{A, C}`. | **Match** (`siblingRangeIds` for `Shift+Click`, respecting two-sided visual halves; `Ctrl/⌘+Click` toggles). |
| **D-3** (marquee touching a corner of a topic) | **Partial intersection** selects the topic (`碰到即選`). | **Match** (`SelectionMode.Partial`). |

## Evidence & Publication Review

- **Evidence**: Operator manual trial log (`SESSION-20261216-01`) on confirmed build `20.1.231 (64-bit)` / Windows 11.
- **Publication review**: **PASS** — text-only sanitized evidence using synthetic labels (`Root`, `R1`, `R1a`, `R1b`, `R2`, `L1`, `L1a`, `L1b`, `L2`, `A`–`D`). No private files, paths, or screenshots committed.

## Open Questions

1. **Repeatability (`T2`)**: Run a second independent trial before promoting items from `IMPLEMENTED` to `VERIFIED`.
2. **Multi-selection `Delete` focus**: Exact anchor when deleting non-contiguous multi-selected nodes across branches.
3. **Floating topic arrow navigation**: Cross-tree jump between central tree and floating topics (currently floating trees navigate within themselves).
