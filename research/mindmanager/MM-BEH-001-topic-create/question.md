# MM-BEH-001 — Question & Scope

- **Experiment ID**: `MM-BEH-001`
- **Question**: On MindManager desktop, what are the exact state transitions, selection/focus outcomes, and Undo/Redo boundaries for topic creation, inline editing commit/cancel, blur, and modifier keys (`Enter`, `Shift+Enter`, `Ctrl+Enter`, `Insert`, `Tab`, `Shift+Tab`, `F2`, double-click, `Escape`, `Ctrl+Z`, `Ctrl+Y`, `Ctrl+Shift+Z`) — corresponding to protocol questions **Q1, Q2, Q3, Q6**?
- **Scope**:
  - Central topic (`Root`) and normal topics (`A`, `A1`, `B`) in default map layout.
  - Selected (non-editing) vs inline text-editing states; existing topics vs newly created topics (untyped and typed).
  - Keyboard creation/navigation (`Enter`, `Shift+Enter`, `Ctrl+Enter`, `Insert`, `Tab`, `Shift+Tab`), edit entry (`F2`, double-click, type-to-edit), cancel/blur (`Escape`, pane click), and Undo/Redo (`Ctrl+Z`, `Ctrl+Y`, `Ctrl+Shift+Z`).
- **Non-scope**:
  - Delete focus (`Q4`), arrow-key spatial navigation (`Q5`), drag/reparent, floating topic creation by canvas double-click, structural objects, styles, tasks, Chinese IME composition trials, and `.mmap` file serialization / Oracle round-trip.
- **Date / timezone**: 2026-12-07 to 2026-12-08 (`Asia/Taipei`)
- **Operator / evidence custodian**: `OP-01` (project owner; personal identity, paths, and license key excluded from public evidence)
- **Permission / provenance**: Legally licensed personal desktop installation of MindManager operated manually via black-box UI interaction on a freshly created synthetic map. No proprietary source code, binaries, license keys, brand assets, or raw screenshots are published.
- **MindManager version / build**: `20.1.231 (64-bit)`, build date `2020-01-24` (visually confirmed from `Help → About`; raw screenshot excluded because it contains a license key)
- **Platform / OS / locale / input method**: Windows 11 / `zh-CN` UI locale / English half-width input
- **Observation method**: `manual`
- **Reference document or session**: `SESSION-20261207-01` (single-trial manual black-box session)
