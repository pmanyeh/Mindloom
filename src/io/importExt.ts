// Pure filename classifiers for OS drag-and-drop import routing. Kept separate from
// `importDispatch.ts` (which App.tsx imports eagerly) so lazy chunks (StartScreen, FlowMindMap)
// can classify dropped files without pulling shared-chunk overhead onto the First-load JS path.

const IMPORTABLE_FILE_RE =
  /\.(mindloom|mmst|mmap|mmp|xmind|mm|smmx|itmz|mind|mup|opml|mmd|mermaid|md|markdown|json|docx|xlsx|textpack|textbundle)$/i;

/** Pure mind-map / outline formats that should ALWAYS import & open as a map even when dropped
 *  directly on top of a topic on a dense canvas. Dual-purpose files (.md/.json/.docx/.xlsx) still
 *  attach when dropped onto a specific topic, and import & open when dropped on empty canvas. */
const ALWAYS_IMPORT_MAP_RE =
  /\.(mindloom|mmst|mmap|mmp|xmind|mm|smmx|itmz|mind|mup|opml|mmd|mermaid|textpack|textbundle)$/i;

export function isImportableFileName(name: string): boolean {
  return IMPORTABLE_FILE_RE.test(name);
}

export function isAlwaysImportMapFileName(name: string): boolean {
  return ALWAYS_IMPORT_MAP_RE.test(name);
}
