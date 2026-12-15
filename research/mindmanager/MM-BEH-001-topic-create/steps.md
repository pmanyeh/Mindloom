# MM-BEH-001 — Initial State & Exact Actions

## Initial State

- **Synthetic map**: Newly created blank map with neutral text only (no private files):
  - `Root`
    - `A`
      - `A1`
    - `B`
- **Layout / view**: Default MindManager map layout, all branches expanded, no filter or read-only lock, no side panel capturing keyboard focus.
- **Input method**: English half-width keyboard input.

## Exact Actions

### Q1 — Topic Creation & Commit (`Enter` / `Tab`)
- **Q1-1a**: Select `Root` (not editing) → press `Enter`.
- **Q1-1b**: Select `Root` (not editing) → press `Tab`.
- **Q1-2a**: Select `A` (not editing) → press `Enter`.
- **Q1-2b**: Select `A` (not editing) → press `Tab`.
- **Q1-3a**: Enter inline text edit on existing `A`, change text to `A-edit` → press `Enter`.
- **Q1-3b**: Enter inline text edit on existing `A`, change text to `A-edit` → press `Tab`.
- **Q1-4a**: Create a new topic (untyped, default text) → immediately press `Enter`.
- **Q1-4b**: Create a new topic, type `X` → press `Enter`.
- **Q1-4c**: Create a new topic, type `X` → press `Tab`.

### Q2 — Modifiers & `Insert` (`Shift+Enter` / `Shift+Tab` / `Insert` / `Ctrl+Enter`)
- **Q2-1**: Select `A` (not editing) → test separately: `Shift+Enter`, `Shift+Tab`, `Insert`, `Ctrl+Enter`.
- **Q2-2**: While inline editing a topic → test separately: `Shift+Enter`, `Shift+Tab`, `Insert`.

### Q3 — Edit Entry, Cancel & Blur (`F2` / Double-click / `Escape` / Blur)
- **Q3-1a**: Select existing `A` → press `F2`.
- **Q3-1b**: Double-click existing `A`.
- **Q3-2a**: Edit existing `A` to `A-temp` → press `Escape`.
- **Q3-2b**: Edit existing `A` to `A-temp` → click blank canvas (`blur`).
- **Q3-3a**: Create a new topic (untyped) → press `Escape`.
- **Q3-3b**: Create a new topic, type `NewText` → press `Escape`.
- **Q3-3c**: Create a new topic, type `NewText` → click blank canvas (`blur`).

### Q6 — Undo / Redo Transaction Boundary
- **Q6-1a**: Select `A` → create new topic → type `X` → press `Enter` → press `Ctrl+Z` once, then press `Ctrl+Z` a second time.
- **Q6-1b**: After the 1st `Ctrl+Z` above, test `Ctrl+Y` and `Ctrl+Shift+Z`.
- **Q6-2**: Edit existing `A` to `A2` → press `Enter` → press `Ctrl+Z` once.
