import "@xyflow/react/dist/style.css";
import {
  ConnectionMode,
  type NodeChange,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  ViewportPortal,
  useEdgesState,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  useStoreApi,
} from "@xyflow/react";
import {
  type CSSProperties,
  Fragment,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { ContextMenu, MenuItem, MenuLabel, MenuSeparator } from "../design/primitives";
import { colors, motion } from "../design/tokens";
import { isEditableElement } from "../domEditable";
import { useLongPress } from "../hooks/useLongPress";
// `../i18n/registry`, NOT the `../i18n` barrel: the barrel pulls in the eager core catalogue, which
// would drag the whole chrome catalogue into this lazy chunk. The side-effect import registers the
// canvas catalogue when this chunk loads. There's a test asserting the canvas strings stay out of the
// entry chunk.
import { t } from "../i18n/registry";
import { MARKER_PALETTE, markerImage } from "../icons";
import "./flow/messages";
import { isAlwaysImportMapFileName, isImportableFileName } from "../io/importExt";
import { parseOutline } from "../io/pasteOutline";
import { hasFormatting, richToPlain, sanitizeRich } from "../io/richText";
import { isDangerousUrl } from "../io/urlSafety";
import type { Boundary, CanvasShape, MapNode, MindMapDoc, Summary } from "../model/types";
import { PRIORITY_LEVELS, cyclePriority, priorityLabel } from "../priority";
import { cycleTaskProgress, nextProgressLevel } from "../progress";
import { isStandalonePwa } from "../pwa/standalone";
import { setSavedViews } from "../savedViews";
import { getBranches, setBranches } from "../store/branchClipboard";
import { todayISO } from "../taskDate";
import { useIsMobile } from "../useIsMobile";
import {
  type CanvasSession,
  type DocSnapshot,
  type MindMapHandle,
  type MindMapProps,
  type SelectedOverlay,
  classifyLink,
} from "./contract";
import { BackgroundImage } from "./flow/BackgroundImage";
import { Boundaries } from "./flow/Boundaries";
import { BraceConnectors } from "./flow/BraceConnectors";
import { BranchEdge } from "./flow/BranchEdge";
import { BulkNodeMenu, MenuTagsSection } from "./flow/BulkNodeMenu";
import {
  AffordanceScale,
  CoachMark,
  DragGhost,
  type DragGhostSpec,
  DropPreview,
  type DropPreviewSpec,
  LegendPanel,
  MinimapPanel,
  StatusBar,
} from "./flow/CanvasOverlays";
import { CanvasOverlaysSR } from "./flow/CanvasOverlaysSR";
import { CanvasRelationshipsSR } from "./flow/CanvasRelationshipsSR";
import { CrosslinkEdge } from "./flow/CrosslinkEdge";
import { DiagramBackdrop } from "./flow/DiagramBackdrop";
import { ShapeLayer } from "./flow/ShapeLayer";
import { Summaries } from "./flow/Summaries";
import { TopicNode } from "./flow/TopicNode";
import { LAYOUT_ANIM_MS, easeInOutCubic, lerp, prefersReducedMotion } from "./flow/animateLayout";
import { type BraceGroup, computeBraces } from "./flow/brace";
import { buildFlowState } from "./flow/buildFlowState";
import {
  getCopiedCallout,
  invalidateCalloutPaste,
  isCalloutClipboardFresh,
  markCalloutClipboardStale,
  setCopiedCallout,
  shouldPasteCallout,
} from "./flow/calloutClipboard";
import {
  type CopiedFormat,
  addAttachmentAny,
  addCalloutToTarget,
  addChildInCallout,
  addFloatingTopicAt,
  addHyperlinkAny,
  addLinkAny,
  addSiblingInCallout,
  addSubtreeInCallout,
  applyCopiedFormat,
  applyFormatToBranch,
  applyFormatToSameLevel,
  bulkToggleIconAny,
  bulkToggleTagAny,
  calloutToMapNodeFresh,
  clearFloatingPos,
  collectAllTags,
  collectCalloutSubtreeIds,
  collectSubtreeIds,
  cycleMarkerAny,
  detachBranchAt,
  duplicateInCallout,
  expandBoundariesForNewChildren,
  expandSummariesForNewChildren,
  extractNodeFormat,
  filterTreePositionChanges,
  findDirectHitNode,
  findNodeOrCalloutAsMapNode,
  indentInCallout,
  insertParentInCallout,
  isInsideCallout,
  locateInCallouts,
  moveCalloutById,
  moveSiblingInCallout,
  mutateCalloutTarget,
  outdentInCallout,
  pasteCalloutAsNextSibling,
  pasteCalloutToTarget,
  pasteNodesAsCallouts,
  pasteSubtreeAsNextSibling,
  removeAttachmentAny,
  removeHyperlinkAny,
  removeInCallout,
  renameInCallout,
  reparentCalloutHost,
  resizeImageAny,
  reverseLink,
  scaleImageToWidth,
  setCalloutColorById,
  setDurationAny,
  setIconsAny,
  setImageAny,
  setImagePositionAny,
  setLinkHandles,
  setResourcesAny,
  setTopicSpacing,
  shiftDatesAny,
  toggleCollapseInCallout,
  toggleFloatingSide,
  toggleMarkerAny,
} from "./flow/calloutTree";
import { resolveDropTarget } from "./flow/dropTarget";
import { EditingContext } from "./flow/editing";
import {
  branchDepthInfo,
  collapseBranchDeep,
  expandBranchToLevel,
  expandNextLevel,
} from "./flow/expandLevels";
import { type NodeRect, buildFlowSvg } from "./flow/exportSvg";
import { nodeAtPoint } from "./flow/floating";
import {
  type History,
  createHistory,
  record,
  redo as redoHistory,
  undo as undoHistory,
} from "./flow/history";
import { keyIntent } from "./flow/keyIntent";
import { computeLayout, estimateSizeOf } from "./flow/layout";
import type { LinkCandidate } from "./flow/linkAutocomplete";
import { LinkEditContext } from "./flow/linkEdit";
import { arrowNavigate, siblingRangeIds } from "./flow/navigation";
import { FIT_MAX_ZOOM } from "./flow/nodeChrome";
import { countDescendants, subtreeIds } from "./flow/nodeWalk";
import {
  type OpResult,
  addChild,
  addFloatingTopic,
  addShape,
  addSibling,
  addSiblingBefore,
  addStickyNote,
  addSubtree,
  alignNodes,
  applyAcrossIds,
  assignBranchColors,
  assignSides,
  balanceMap,
  clearBackdrop,
  deleteBoundary,
  deleteLink,
  deleteNode,
  deleteNodes,
  deleteShape,
  deleteSummary,
  deleteTag,
  detachBranch,
  distributeNodes,
  effectiveLineDash,
  findAnyNode,
  findNode,
  findParent,
  groupBranch,
  groupNodes,
  groupSummary,
  indent,
  insertParent,
  isolateBranch,
  maximalBranchIds,
  mergeStyle,
  moveInTree,
  moveSelectionInTree,
  moveSibling,
  nextTabSelectionId,
  outdent,
  pasteBranch,
  renameTag,
  reparent,
  replaceTopics,
  selectionFields,
  selectionMarkers,
  selectionTags,
  setAccentColor,
  setAllExpanded,
  setBackdrop,
  setBackdropColor,
  setBackdropRings,
  setBackground,
  setBackgroundImage,
  setBoundaryColor,
  setBoundaryDash,
  setBoundaryLabel,
  setBoundaryShape,
  setBranchColor,
  setBranchGrowth,
  setConnectorStyle,
  setDue,
  setExpandedToLevel,
  setFontFamily,
  setFontScale,
  setFreeform,
  setHyperlink,
  setLegend,
  setLineDash,
  setLineJumps,
  setLinkArrow,
  setLinkLabel,
  setLinkStyle,
  setNodeLayout,
  setNodePos,
  setNodePositions,
  setNodeSide,
  setNote,
  setNumberStyle,
  setPriority,
  setProgress,
  setRollup,
  setRules,
  setShapeColor,
  setShapeKind,
  setShapeRect,
  setShowLinkTypes,
  setSlides,
  setStart,
  setSummaryColor,
  setSummaryLabel,
  setTags,
  setTopic,
  setTopicRich,
  sortChildren,
  subtreeExportDoc,
  toggleCollapse,
  toggleLocked,
  viewDoc,
} from "./flow/ops";
import type { NodeSizes } from "./flow/ops";
import { project } from "./flow/project";
import {
  type OverlaySelect,
  resolveSelectedEdge,
  resolveSelectedNode,
  resolveSelectedOverlay,
} from "./flow/selectionResolve";
import { moveShapeAndCapture } from "./flow/shapeCapture";
import { type GuideLine, computeSnap } from "./flow/snap";
import type { EdgeData, FlowEdge, TopicNode as TopicNodeT } from "./flow/types";
import { useLatestRef } from "./flow/useLatestRef";
import { isViewIntent, onlyFoldsChanged } from "./flow/viewOnly";
import { shouldVirtualize } from "./flow/virtualize";
import { mindManagerTheme } from "./theme";

// React Flow canvas — a fully editable engine. Inline topic editing (double-click / F2),
// keyboard tree-building (Enter/Tab/Shift+Tab/Delete), drag-to-reparent, a right-click context
// menu, undo/redo (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, doc-snapshot stack), theming via CSS vars,
// SVG export (native <text>, authored from the model + live node rects), and the model-mutating
// MindMapHandle methods. Every edit is a pure op on the canonical doc → re-project → re-layout →
// onChange, so the model is the single source of truth.

const nodeTypes = { topic: TopicNode };
// Module-level so the mount fit's options object is referentially stable across renders.
const FIT_VIEW_OPTIONS = { maxZoom: FIT_MAX_ZOOM };
const edgeTypes = { branch: BranchEdge, crosslink: CrosslinkEdge };

// Undo coalescing window (S4): repeated same-key cycle edits (priority/progress/task) inside this many
// ms collapse into one undo step, so a chip-spree reverts in a single Ctrl+Z.
const COALESCE_MS = 600;

// Per-overlay-kind op table: routes a label / colour / delete edit to the right boundary / summary /
// callout op, so the three-way kind dispatch lives in ONE place instead of being re-spelled in each
// overlay handle method (add a 4th overlay kind → one entry here, not three edits).
const OVERLAY_OPS: Record<
  SelectedOverlay["kind"],
  {
    label: (
      doc: MindMapDoc,
      sel: SelectedOverlay,
      value: string,
    ) => ReturnType<typeof setBoundaryLabel>;
    color: (
      doc: MindMapDoc,
      sel: SelectedOverlay,
      value: string,
    ) => ReturnType<typeof setBoundaryColor>;
    del: (doc: MindMapDoc, sel: SelectedOverlay) => ReturnType<typeof deleteBoundary>;
  }
> = {
  boundary: {
    label: (d, s, v) => setBoundaryLabel(d, s.id, v),
    color: (d, s, v) => setBoundaryColor(d, s.id, v),
    del: (d, s) => deleteBoundary(d, s.id),
  },
  summary: {
    label: (d, s, v) => setSummaryLabel(d, s.id, v),
    color: (d, s, v) => setSummaryColor(d, s.id, v),
    del: (d, s) => deleteSummary(d, s.id),
  },
  callout: {
    label: (d, s, v) => renameInCallout(d, s.id, v),
    color: (d, s, v) => setCalloutColorById(d, s.id, v),
    del: (d, s) => removeInCallout(d, s.id),
  },
};

// Callout-aware tree op wrappers: route seamlessly to `calloutTree.ts` whenever `id` is a Callout
// root or lives inside a Callout subtree, otherwise delegate to standard `ops.ts`.
function addChildAny(doc: MindMapDoc, id: string, topic = "") {
  if (isInsideCallout(doc, id)) return addChildInCallout(doc, id, topic);
  const res = addChild(doc, id, topic);
  if (!res.selectId) return res;
  const withB = expandBoundariesForNewChildren(doc, res, id, [res.selectId]);
  return expandSummariesForNewChildren(doc, withB, id, [res.selectId]);
}
function addSubtreeAny(doc: MindMapDoc, id: string, nodes: MapNode[]) {
  if (isInsideCallout(doc, id)) return addSubtreeInCallout(doc, id, nodes);
  const res = addSubtree(doc, id, nodes);
  const addedIds = collectSubtreeIds(nodes);
  const withB = expandBoundariesForNewChildren(doc, res, id, addedIds);
  return expandSummariesForNewChildren(doc, withB, id, addedIds);
}
function addSiblingAny(doc: MindMapDoc, id: string, topic = "", before = false) {
  if (isInsideCallout(doc, id)) return addSiblingInCallout(doc, id, topic, before);
  return before ? addSiblingBefore(doc, id, topic) : addSibling(doc, id, topic);
}
function insertParentAny(doc: MindMapDoc, id: string, topic = "") {
  return isInsideCallout(doc, id)
    ? insertParentInCallout(doc, id, topic)
    : insertParent(doc, id, topic);
}
function renameAny(doc: MindMapDoc, id: string, rich: string | undefined, plain: string) {
  return isInsideCallout(doc, id)
    ? renameInCallout(doc, id, plain, rich)
    : setTopicRich(doc, id, rich, plain);
}
function removeAny(doc: MindMapDoc, id: string) {
  return isInsideCallout(doc, id) ? removeInCallout(doc, id) : deleteNode(doc, id);
}
function removeManyAny(doc: MindMapDoc, ids: string[]) {
  if (!ids.some((id) => isInsideCallout(doc, id))) return deleteNodes(doc, ids);
  let cur = doc;
  let removed = 0;
  let selectId: string | undefined;
  for (const id of ids) {
    const r = removeAny(cur, id);
    if (r.doc !== cur) {
      cur = r.doc;
      removed += 1;
      selectId = r.selectId;
    }
  }
  return { doc: cur, selectId, removed };
}
function toggleCollapseAny(doc: MindMapDoc, id: string) {
  return isInsideCallout(doc, id) ? toggleCollapseInCallout(doc, id) : toggleCollapse(doc, id);
}
function moveSiblingAny(doc: MindMapDoc, id: string, dir: "up" | "down") {
  return isInsideCallout(doc, id) ? moveSiblingInCallout(doc, id, dir) : moveSibling(doc, id, dir);
}
function indentAny(doc: MindMapDoc, id: string) {
  return isInsideCallout(doc, id) ? indentInCallout(doc, id) : indent(doc, id);
}
function outdentAny(doc: MindMapDoc, id: string) {
  return isInsideCallout(doc, id) ? outdentInCallout(doc, id) : outdent(doc, id);
}
function setNoteAny(doc: MindMapDoc, id: string, note: string) {
  if (!isInsideCallout(doc, id)) return setNote(doc, id, note);
  return mutateCalloutTarget(doc, id, (tgt) => {
    tgt.note = note.trim() ? note : undefined;
    return true;
  });
}
function toggleIconAny(doc: MindMapDoc, id: string, icon: string) {
  return toggleMarkerAny(doc, id, icon);
}
function setTagsAny(doc: MindMapDoc, id: string, tags: string[]) {
  if (!isInsideCallout(doc, id)) return setTags(doc, id, tags);
  return mutateCalloutTarget(doc, id, (tgt) => {
    tgt.tags = tags.length > 0 ? tags : undefined;
    return true;
  });
}
function setHyperlinkAny(doc: MindMapDoc, id: string, url: string) {
  if (!isInsideCallout(doc, id)) return setHyperlink(doc, id, url);
  return mutateCalloutTarget(doc, id, (tgt) => {
    tgt.hyperlink = url.trim() || undefined;
    return true;
  });
}
function mergeStyleAny(doc: MindMapDoc, id: string, patch: Parameters<typeof mergeStyle>[2]) {
  if (!isInsideCallout(doc, id)) return mergeStyle(doc, id, patch);
  return mutateCalloutTarget(doc, id, (tgt) => {
    const entries = Object.entries({ ...(tgt.style ?? {}), ...patch }).filter(
      ([, v]) => v !== undefined && v !== "",
    );
    tgt.style = entries.length > 0 ? Object.fromEntries(entries) : undefined;
    return true;
  });
}
function setBranchColorAny(doc: MindMapDoc, id: string, color: string) {
  const hit = locateInCallouts(doc, id);
  if (hit?.kind === "callout") return setCalloutColorById(doc, id, color);
  if (hit?.kind === "callout-node") return setCalloutColorById(doc, hit.rootCallout.id, color);
  return setBranchColor(doc, id, color);
}
function patchCalloutTask(
  doc: MindMapDoc,
  id: string,
  patch: Record<string, string | number | undefined>,
) {
  return mutateCalloutTarget(doc, id, (tgt) => {
    const entries = Object.entries({ ...(tgt.task ?? {}), ...patch }).filter(
      ([, v]) => v !== undefined && v !== "",
    );
    tgt.task = entries.length > 0 ? Object.fromEntries(entries) : undefined;
    return true;
  });
}
function setPriorityAny(doc: MindMapDoc, id: string, priority: number | undefined) {
  return isInsideCallout(doc, id)
    ? patchCalloutTask(doc, id, { priority })
    : setPriority(doc, id, priority);
}
function setProgressAny(doc: MindMapDoc, id: string, progress: number | undefined) {
  return isInsideCallout(doc, id)
    ? patchCalloutTask(doc, id, { progress })
    : setProgress(doc, id, progress);
}
function setDueAny(doc: MindMapDoc, id: string, due: string | undefined) {
  return isInsideCallout(doc, id)
    ? patchCalloutTask(doc, id, { due: due || undefined })
    : setDue(doc, id, due);
}
function setStartAny(doc: MindMapDoc, id: string, start: string | undefined) {
  return isInsideCallout(doc, id)
    ? patchCalloutTask(doc, id, { start: start || undefined })
    : setStart(doc, id, start);
}

// Shared empty arrays so the boundary/summary overlays get a stable prop ref when the doc has none
// (a fresh `[]` each render would defeat their React.memo). Frozen to flag them as never-mutated.
const EMPTY_BOUNDARIES: readonly Boundary[] = Object.freeze([]);
const EMPTY_SUMMARIES: readonly Summary[] = Object.freeze([]);
const EMPTY_SHAPES: CanvasShape[] = [];

function themeVars(theme: MindMapProps["theme"]): CSSProperties {
  const v = (theme ?? mindManagerTheme).cssVar;
  return {
    "--mm-node-bg": v["--bgcolor"],
    "--mm-color": v["--color"],
    "--mm-root-bg": v["--root-bgcolor"],
    "--mm-root-color": v["--root-color"],
    "--mm-line-color": v["--line-color"],
    background: v["--main-bgcolor"],
  } as CSSProperties;
}

function FlowInner({
  doc,
  theme,
  direction = "side",
  numbered = false,
  spellcheck = false,
  litIds = null,
  hideUnmatched = false,
  highlightIds = null,
  drillId = null,
  onChange,
  onSelect,
  onSelectionCount,
  onSelectionFields,
  onSelectionMarkerTags,
  onSelectEdge,
  onSelectOverlay,
  onOpenNote,
  onOpenInfo,
  readOnly = false,
  onMapLink,
  onDropFilesOnNode,
  onImportFiles,
  onExportBranch,
  onHistory,
  onDelete,
  onFormatPainterChange,
  onHint,
  initialSession,
  libraryMaps = [],
  reducedMotion = false,
  activeView = "map",
  onSetView,
  ref,
}: MindMapProps) {
  const palette = (theme ?? mindManagerTheme).palette;
  const isMobile = useIsMobile();
  // Latest-value ref so the many viewport-animation callsites can read the current reduced-motion
  // preference without each callback/handle taking it as a dependency (refs are exempt from
  // exhaustive-deps). Each animation duration becomes 0 when motion is reduced.
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  // Drill-in (#4): re-root the *view* at `drillId` so its subtree fills the canvas. `viewDoc` returns
  // the full doc unchanged when not drilled, so the normal path is untouched; edits still run on the
  // full doc (docRef), making drilling a pure view transform.
  const viewOf = useMemo(() => viewDoc(doc, drillId), [doc, drillId]);
  const projected = useMemo(
    () =>
      project(
        viewOf,
        palette,
        numbered,
        viewOf.meta?.freeform ? "freeform" : direction,
        new Map(libraryMaps.map((m) => [m.id, m.title])),
      ),
    [viewOf, palette, numbered, direction, libraryMaps],
  );
  const initialNodes = useMemo(() => {
    const pos = computeLayout(
      projected.nodes,
      projected.edges,
      estimateSizeOf(projected.nodes),
      direction,
      viewOf.meta?.topicSpacing,
    );
    return projected.nodes.map((n) => ({ ...n, position: pos.get(n.id) ?? n.position }));
    // direction included so a fresh mount honours it; live changes handled by the effect below.
  }, [projected, direction, viewOf.meta?.topicSpacing]);
  const [nodes, setNodes, onNodesChange] = useNodesState<TopicNodeT>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(projected.edges);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Multi-selection: this set drives the canvas selection flags; `selectedId` is the anchor (the
  // last-touched node) that every single-node behaviour — keyboard, popover, per-item edits — keeps
  // using. For a single selection the set is just {anchor}.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  // The selected relationship (cross-link) edge, if any. Mutually exclusive with node selection —
  // selecting an edge clears the node anchor/set and vice-versa; drives the EdgeInspector + the halo.
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  // The selected overlay object (boundary / summary / callout), if any. The 4th selection channel —
  // mutually exclusive with node + edge; drives the OverlayInspector + the overlay halo.
  const [selectedOverlay, setSelectedOverlay] = useState<SelectedOverlay | null>(null);
  // The selected free background shape / container (Tier 4 items 23 + 22), if any. A peer selection
  // channel — mutually exclusive with node / edge / overlay; drives the shape halo + inline toolbar.
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  // When edit was started by typing on a selected node, the character to seed the editor with
  // (caret at end); null for a normal edit (double-click / F2 / new node → seed topic, select all).
  const [editSeed, setEditSeed] = useState<string | null>(null);
  // True when editing transitioned live from the standby IME sink (compositionstart / direct input)
  // so TopicNode preserves the browser's live composition buffer instead of overwriting textContent.
  const [liveEdit, setLiveEdit] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  // Relationship right-click menu (edit label / arrow / line / type / delete) — the edge counterpart
  // of the node menu, replacing the old jump-straight-to-delete confirm.
  const [edgeMenu, setEdgeMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  // Empty-pane right-click menu (add topic / paste branch / fit / reset zoom). Separate from the node
  // menu above; opened from the canvas wrapper's onContextMenu when the bare pane is the target.
  const [paneMenu, setPaneMenu] = useState<{ x: number; y: number } | null>(null);
  // Touch/pen long-press on the bare canvas → the same pane menu right-click opens (touch has no
  // right-click). The target guard mirrors onContextMenu so a press on a node/control doesn't fire it.
  const paneLongPress = useLongPress((e) => {
    if ((e.target as HTMLElement)?.classList?.contains("react-flow__pane")) {
      setMenu(null);
      setPaneMenu({ x: e.clientX, y: e.clientY });
    }
  });
  // Right-click menu for overlays (boundary / summary / callout) — recolour / shape / delete. Kept
  // separate from the node `menu` (which is keyed by node id) since it carries the selected overlay.
  const [overlayMenu, setOverlayMenu] = useState<{
    x: number;
    y: number;
    overlay: { kind: SelectedOverlay["kind"]; id: string; nodeId?: string };
  } | null>(null);
  // While set, the next node click completes a relationship from this node (the "Link to…" gesture).
  const [linkingFrom, setLinkingFrom] = useState<string | null>(null);
  // Space-bar pan (A1): while the space bar is held the canvas enters "pan from anywhere" mode. Left
  // drag already pans the background, but in tree mode a drag that starts *on a topic* re-parents it —
  // so holding space makes every node pointer-inert (via the `.mm-space-pan` wrapper class), letting the
  // drag fall through to the pane's pan even over a topic, with a grab cursor. Matches Figma / XMind.
  const [spacePan, setSpacePan] = useState(false);
  // Canvas landmark ref (used by keyboard navigation to pan only when the target is off-screen).
  const canvasElRef = useRef<HTMLElement | null>(null);
  // Right-button drag-to-pan guard (D-1): tracks mousedown origin + whether d3-zoom actually panned
  // (d3-zoom captures mousemove on window and stops propagation, so checking pan + contextmenu delta
  // in capture phase reliably suppresses the menu after a drag while keeping in-place right-click).
  const rightDragRef = useRef<{ x: number; y: number; panned: boolean } | null>(null);
  // Timestamp of the last marquee drag end so a trailing synthetic/browser click on the pane
  // right after releasing a marquee box never clears the freshly selected nodes.
  const marqueeEndAtRef = useRef(0);
  // Defer React/App-level selection propagation while a marquee box is actively being dragged so
  // sweeping across many topics stays 60fps with zero first-pixel hitch; commit once on release.
  const marqueeActiveRef = useRef(false);
  const pendingMarqueeRef = useRef<{ id: string }[] | null>(null);
  // The corner minimap (toggled from the status bar's zoom menu); the choice persists. Off by default
  // everywhere — it covered topics in the bottom-right corner of even a 7-topic map — but an explicit
  // stored choice wins.
  const [minimapOpen, setMinimapOpen] = useState(() => {
    try {
      return localStorage.getItem("mindmap-minimap-open") === "true";
    } catch {
      return false;
    }
  });
  const toggleMinimap = () =>
    setMinimapOpen((v) => {
      const next = !v;
      try {
        localStorage.setItem("mindmap-minimap-open", String(next));
      } catch {
        // preference is best-effort
      }
      return next;
    });
  // The current doc, mirrored for render-time consumers (boundary + callout overlays). The
  // canvas is model-first: edits update docRef + RF state via sync(); App keeps the `doc` prop
  // stable during a session, so the overlays must track this live copy, not the prop.
  const [renderDoc, setRenderDoc] = useState(doc);
  // The empty-map coachmark (#1) is dismissed for good on the first edit (any path into edit mode).
  const [coachDismissed, setCoachDismissed] = useState(false);
  // During a drag-to-reparent, the node the dragged topic would drop under (highlighted live). (#11)
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  // MindManager-style visual drag preview (blue branch stub + pill showing child/before/after slot).
  const [dropPreview, setDropPreview] = useState<DropPreviewSpec | null>(null);
  // Translucent floating ghost chip following the cursor during tree-mode drag (no stretched lines).
  const [dragGhost, setDragGhost] = useState<DragGhostSpec | null>(null);
  // Free-canvas alignment guide lines shown while dragging (cleared on drag stop).
  const [guides, setGuides] = useState<GuideLine[]>([]);
  // The cross-link whose label is being inline-edited on the canvas (double-click), or null.
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [editingBoundaryId, setEditingBoundaryId] = useState<string | null>(null);
  const [editingSummaryId, setEditingSummaryId] = useState<string | null>(null);
  const [formatPainterMode, setFormatPainterMode] = useState<"off" | "once" | "locked">("off");
  const formatPainterModeRef = useLatestRef(formatPainterMode);
  const copiedFormatRef = useRef<CopiedFormat | null>(null);
  const onFormatPainterChangeRef = useLatestRef(onFormatPainterChange);
  const updatePainterMode = useCallback((next: "off" | "once" | "locked") => {
    setFormatPainterMode(next);
    onFormatPainterChangeRef.current?.(next);
  }, []);
  const [fileDragOver, setFileDragOver] = useState(false);
  const fileDragDepthRef = useRef(0);
  const {
    fitView,
    getNodes,
    getEdges,
    setCenter,
    getViewport,
    setViewport,
    screenToFlowPosition,
    zoomTo,
    zoomIn,
    zoomOut,
  } = useReactFlow();
  const rfStore = useStoreApi();
  const initialized = useNodesInitialized();

  // Refs so the stable callbacks below always read the latest values.
  const docRef = useRef(doc);
  // Seed from a restored tab session (lossless tab switching) when one is supplied; else fresh.
  // Captured once at mount: App deletes the cached session right after restore (one-shot), so reading
  // the live prop later would flip ReactFlow's fitView false→true and re-fit away the restored
  // viewport. FlowInner remounts on a real tab/version change (its key), so this stays correct.
  const mountSession = useRef(initialSession);
  const historyRef = useRef<History<DocSnapshot>>(
    mountSession.current?.history ?? createHistory<DocSnapshot>(),
  );
  // Undo coalescing (S4): rapid repeated edits to the SAME node+field (priority / progress / task chip
  // spree) within COALESCE_MS collapse into ONE undo step — `apply` skips pushing a new snapshot while
  // the key matches inside the window, so undoing once jumps back to the pre-spree state. Any other
  // edit (no key / different key) resets it, preserving normal undo granularity.
  const coalesceRef = useRef<{ key: string; at: number } | null>(null);
  // Mirror refs: each tracks the latest prop/state so the stable callbacks below read live values
  // without re-creating. (docRef/historyRef/mountSession are NOT mirrors — they hold their own state.)
  const paletteRef = useLatestRef(palette);
  const directionRef = useLatestRef(direction);
  const drillIdRef = useLatestRef(drillId);
  const numberedRef = useLatestRef(numbered);
  const litIdsRef = useLatestRef(litIds);
  const hideUnmatchedRef = useLatestRef(hideUnmatched);
  const highlightIdsRef = useLatestRef(highlightIds);
  const selectedRef = useLatestRef(selectedId);
  const selectedIdsRef = useLatestRef(selectedIds);
  const selectedEdgeIdRef = useLatestRef(selectedEdgeId);
  const onSelectEdgeRef = useLatestRef(onSelectEdge);
  const selectedOverlayRef = useLatestRef(selectedOverlay);
  const onSelectOverlayRef = useLatestRef(onSelectOverlay);
  const editingRef = useLatestRef(editingId);
  // The id of the node just created via an add-and-edit (Tab/Enter/＋), so leaving it empty (Escape or
  // click-away) can discard it instead of stranding a blank node — MindManager-style. Cleared on commit.
  const justAddedRef = useRef<string | null>(null);
  // Set to a node id by runSlashCommand: the editor is about to unmount and its blur would otherwise
  // commit/discard the "/query" buffer, clobbering the command's effect. This makes the next
  // commit/cancel for that id a no-op. Self-clears when consumed; also reset on entering a fresh edit.
  const suppressCommitRef = useRef<string | null>(null);
  const linkingFromRef = useLatestRef(linkingFrom);
  const onChangeRef = useLatestRef(onChange);
  const onSelectRef = useLatestRef(onSelect);
  const onMapLinkRef = useLatestRef(onMapLink);
  const onOpenNoteRef = useLatestRef(onOpenNote);
  const onOpenInfoRef = useLatestRef(onOpenInfo);
  const readOnlyRef = useLatestRef(readOnly);
  const onDropFilesOnNodeRef = useLatestRef(onDropFilesOnNode);
  const onImportFilesRef = useLatestRef(onImportFiles);
  const onExportBranchRef = useLatestRef(onExportBranch);
  const onHistoryRef = useLatestRef(onHistory);
  const onDeleteRef = useLatestRef(onDelete);
  const onHintRef = useLatestRef(onHint);
  // On mount, report the (possibly restored) history depths so the chrome's undo/redo buttons match a
  // restored tab session. A fresh canvas reports nothing-to-undo, which is also correct.
  useEffect(() => {
    const h = historyRef.current;
    onHistoryRef.current?.(h.past.length > 0, h.future.length > 0);
  }, []);
  const themeRef = useLatestRef(theme);

  // Layout-transition tween bookkeeping (#16): the in-flight rAF id + the loop's start timestamp.
  const layoutRaf = useRef<number | null>(null);
  const layoutStart = useRef<number | null>(null);
  // Coalesced single-frame re-layout when ResizeObserver reports a node's DOM size changed (e.g.,
  // after renaming a topic or adding a note/tag icon).
  const dimSyncRaf = useRef<number | null>(null);
  // Last-measured DOM sizes keyed by node id: survives collapse → expand AND consecutive sync()
  // passes so nodes never silently regress to estimated sizes.
  const measuredCacheRef = useRef<Map<string, { width: number; height: number }>>(new Map());
  // Cancel any running tween or pending resize re-layout if the canvas unmounts.
  useEffect(
    () => () => {
      if (layoutRaf.current != null) cancelAnimationFrame(layoutRaf.current);
      if (dimSyncRaf.current != null) cancelAnimationFrame(dimSyncRaf.current);
    },
    [],
  );

  // Re-project + re-layout from a doc (with measured sizes when available, else estimated).
  const sync = useCallback(
    (newDoc: MindMapDoc, nextSelected?: string | null, animate = false) => {
      // Cancel any in-flight layout tween or queued resize sync — a fresh sync supersedes both.
      if (layoutRaf.current != null) {
        cancelAnimationFrame(layoutRaf.current);
        layoutRaf.current = null;
      }
      if (dimSyncRaf.current != null) {
        cancelAnimationFrame(dimSyncRaf.current);
        dimSyncRaf.current = null;
      }
      docRef.current = newDoc;
      // The view is re-rooted when drilled (pure transform); docRef stays the FULL doc so every edit,
      // undo, and onChange still operate on the whole map. Overlays read renderDoc, so it's the view.
      const view = viewDoc(newDoc, drillIdRef.current);
      setRenderDoc(view);
      // A structural op passes its result node as the next anchor → selection collapses to it. A
      // bulk edit passes nothing → the multi-selection set is preserved across the re-render.
      if (nextSelected !== undefined) {
        selectedRef.current = nextSelected;
        selectedIdsRef.current = nextSelected ? new Set([nextSelected]) : new Set();
      }
      // Free-canvas mode overrides the picked layout: nodes sit at their own `pos`. The kind also
      // drives project()'s org-chart elbow stamping, so compute it before projecting.
      const kind = newDoc.meta?.freeform ? "freeform" : directionRef.current;
      // Snapshot live nodes and merge with measuredCacheRef so EVERY node — live or previously
      // collapsed — keeps its true DOM size across consecutive sync() passes instead of falling
      // back to text-width estimates when React Flow hasn't re-emitted dimensions for unchanged boxes.
      const liveNodes = getNodes();
      const cache = measuredCacheRef.current;
      const measured: { id: string; measured?: { width?: number; height?: number } | null }[] = [];
      const seen = new Set<string>();
      for (const n of liveNodes) {
        seen.add(n.id);
        const w = n.measured?.width;
        const h = n.measured?.height;
        if (w && h) {
          cache.set(n.id, { width: w, height: h });
          measured.push({ id: n.id, measured: { width: w, height: h } });
        } else {
          const fallback =
            cache.get(n.id) ??
            (n.initialWidth && n.initialHeight
              ? { width: n.initialWidth, height: n.initialHeight }
              : undefined);
          measured.push(fallback ? { id: n.id, measured: fallback } : n);
        }
      }
      for (const [id, size] of cache) {
        if (!seen.has(id)) measured.push({ id, measured: size });
      }
      // The whole model→canvas transform (project → layout → attachSide/attachBow → selection/dimming
      // flags) is the pure, unit-tested buildFlowState(); sync() only owns the React side effects.
      const { nodes, edges } = buildFlowState({
        doc: view,
        palette: paletteRef.current,
        numbered: numberedRef.current,
        kind,
        measured,
        selectedIds: selectedIdsRef.current,
        selectedEdgeId: selectedEdgeIdRef.current,
        litIds: litIdsRef.current,
        hideUnmatched: hideUnmatchedRef.current,
        highlightIds: highlightIdsRef.current,
      });
      // Commit edges and nodes together so nodes and branch lines never desync by a frame.
      setEdges(edges);
      const from = animate ? new Map(liveNodes.map((n) => [n.id, n.position])) : null;
      const moves =
        !!from &&
        !reducedMotionRef.current &&
        !prefersReducedMotion() &&
        nodes.some((n) => {
          const f = from.get(n.id);
          return f && (f.x !== n.position.x || f.y !== n.position.y);
        });
      if (!moves) {
        setNodes(nodes);
        return;
      }
      // For animated transitions, newly appearing nodes start from their nearest surviving ancestor's
      // old position (preventing overlap with unmoved siblings) and Frame 0 commits synchronously in
      // the same React render as setEdges(edges).
      const parentOf = new Map<string, string>();
      for (const e of edges) {
        if (!e.data?.crosslink) parentOf.set(e.target, e.source);
      }
      const startPos = (id: string): { x: number; y: number } | undefined => {
        let cur: string | undefined = id;
        while (cur) {
          const p = from?.get(cur);
          if (p) return p;
          cur = parentOf.get(cur);
        }
        return undefined;
      };
      const frameAt = (e: number) =>
        nodes.map((n) => {
          const f = startPos(n.id);
          return f
            ? { ...n, position: { x: lerp(f.x, n.position.x, e), y: lerp(f.y, n.position.y, e) } }
            : n;
        });
      setNodes(frameAt(0));
      const tick = (now: number) => {
        if (layoutStart.current == null) layoutStart.current = now;
        const t = Math.min(1, (now - layoutStart.current) / LAYOUT_ANIM_MS);
        setNodes(frameAt(easeInOutCubic(t)));
        if (t < 1) {
          layoutRaf.current = requestAnimationFrame(tick);
        } else {
          layoutRaf.current = null;
          layoutStart.current = null;
        }
      };
      layoutStart.current = null;
      layoutRaf.current = requestAnimationFrame(tick);
    },
    [getNodes, setNodes, setEdges],
  );

  // In tree mode (MindManager-style drag), real nodes and all their branch lines stay completely
  // anchored in place while dragging; only a lightweight DragGhost chip follows the cursor, and
  // the actual tree mutation runs on drop. Free-canvas mode still drags real nodes directly.
  // Also monitors React Flow's ResizeObserver `dimensions` updates so renaming a topic or toggling
  // icons/tags re-runs layout once at the true DOM size (keeping elbow buses & sibling gaps aligned).
  const handleNodesChange = useCallback(
    (changes: NodeChange<TopicNodeT>[]) => {
      let resized = false;
      const cache = measuredCacheRef.current;
      for (const c of changes) {
        if (c.type === "dimensions" && c.dimensions?.width && c.dimensions?.height) {
          const prev = cache.get(c.id);
          const nextW = c.dimensions.width;
          const nextH = c.dimensions.height;
          if (
            !prev ||
            Math.abs(nextW - prev.width) >= 1.5 ||
            Math.abs(nextH - prev.height) >= 1.5
          ) {
            cache.set(c.id, { width: nextW, height: nextH });
            if (prev) resized = true;
          }
        }
      }
      if (!docRef.current.meta?.freeform) {
        const filtered = filterTreePositionChanges(
          changes,
          docRef.current.floatingTopics ?? [],
          getNodes(),
        );
        if (filtered.length > 0) onNodesChange(filtered);
      } else {
        onNodesChange(changes);
      }
      if (
        resized &&
        !docRef.current.meta?.freeform &&
        layoutRaf.current == null &&
        dimSyncRaf.current == null
      ) {
        dimSyncRaf.current = requestAnimationFrame(() => {
          dimSyncRaf.current = null;
          if (editingRef.current) {
            // Live position-only re-layout while typing: child/sibling branches smoothly glide out
            // of the way as the edited topic grows or wraps, while keeping every node's `data`
            // identity untouched so the contentEditable caret and IME composition are never disturbed.
            const live = getNodes() as TopicNodeT[];
            const est = estimateSizeOf(live);
            const byId = new Map(live.map((m) => [m.id, m]));
            const sizeOf = (id: string) => {
              const cached = cache.get(id);
              if (cached) return cached;
              const n = byId.get(id);
              if (n?.measured?.width && n?.measured?.height) {
                return { width: n.measured.width, height: n.measured.height };
              }
              return est(id);
            };
            const pos = computeLayout(
              live,
              getEdges() as FlowEdge[],
              sizeOf,
              directionRef.current,
              docRef.current.meta?.topicSpacing,
            );
            setNodes((prev) =>
              prev.map((n) => {
                const p = pos.get(n.id);
                if (
                  !p ||
                  (Math.abs(p.x - n.position.x) < 0.5 && Math.abs(p.y - n.position.y) < 0.5)
                ) {
                  return n;
                }
                return { ...n, position: p };
              }),
            );
          } else {
            sync(docRef.current);
          }
        });
      }
    },
    [onNodesChange, sync, getNodes, getEdges, setNodes],
  );

  // Re-project + refit when the drill target changes (enter / exit / switch). Skips the initial mount
  // so it doesn't fight the restored-session viewport; thereafter a drill change re-roots and fits.
  const drillMounted = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: sync reads drillIdRef; refit only on change.
  useEffect(() => {
    if (!drillMounted.current) {
      drillMounted.current = true;
      return;
    }
    sync(docRef.current);
    const raf = requestAnimationFrame(() =>
      fitView({ duration: reducedMotionRef.current ? 0 : motion.dur.fit, maxZoom: FIT_MAX_ZOOM }),
    );
    return () => cancelAnimationFrame(raf);
  }, [drillId, sync, fitView]);

  const fireSelect = useCallback((id: string | null) => {
    onSelectRef.current?.(resolveSelectedNode(docRef.current, id));
  }, []);

  // Emit the selected relationship (resolved, defaults filled) to the app's EdgeInspector, or null.
  const fireSelectEdge = useCallback((id: string | null) => {
    onSelectEdgeRef.current?.(resolveSelectedEdge(docRef.current, id));
  }, []);

  // Clear any selected relationship (when a node / the pane is selected — they're mutually exclusive).
  const clearEdgeSelection = useCallback(() => {
    if (selectedEdgeIdRef.current !== null) {
      setSelectedEdgeId(null);
      onSelectEdgeRef.current?.(null);
    }
  }, []);

  // Resolve + emit the selected overlay (boundary/summary/callout) to the OverlayInspector, or null.
  // The label is the raw stored value (the inspector edits it; the canvas applies display defaults).
  const fireSelectOverlay = useCallback((sel: OverlaySelect | null) => {
    if (!sel) {
      setSelectedOverlay(null);
      onSelectOverlayRef.current?.(null);
      return;
    }
    const resolved = resolveSelectedOverlay(docRef.current, sel);
    if (!resolved) return; // the overlay is gone — leave the current selection unchanged
    setSelectedOverlay(resolved);
    setSelectedShapeId(null); // overlay selection clears the shape channel
    onSelectOverlayRef.current?.(resolved);
  }, []);

  // Clear any selected overlay (mutually exclusive with node + edge selection).
  const clearOverlaySelection = useCallback(() => {
    if (selectedOverlayRef.current !== null) {
      setSelectedOverlay(null);
      onSelectOverlayRef.current?.(null);
    }
  }, []);

  // Collapse the selection to a single anchor (the single-select path), or clear it (id = null).
  const selectOnly = useCallback((id: string | null) => {
    setSelectedId(id);
    setSelectedIds(id ? new Set([id]) : new Set());
  }, []);

  // Select a topic, open the inspector Notes tab, and move keyboard focus straight into the
  // `.mm-note-editor` contentEditable so the user can start typing immediately (even if the panel
  // was already open on Notes).
  const openAndFocusNote = useCallback(
    (id: string) => {
      selectOnly(id);
      fireSelect(id);
      onOpenNoteRef.current?.();
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const editor = document.querySelector<HTMLElement>(".mm-note-editor");
          if (!editor) return;
          editor.focus();
          const sel = window.getSelection();
          if (sel) {
            const range = document.createRange();
            range.selectNodeContents(editor);
            range.collapse(false);
            sel.removeAllRanges();
            sel.addRange(range);
          }
        }),
      );
    },
    [selectOnly, fireSelect],
  );

  // Per-canvas focus history for Backspace navigation (observed MindManager 20.1.231, MM-BEH-002).
  // Records every distinct focused topic id; Backspace steps back to the previous surviving topic.
  const focusHistoryRef = useRef<string[]>([]);
  const navigatingBackRef = useRef(false);
  useEffect(() => {
    if (!selectedId) return;
    if (navigatingBackRef.current) {
      navigatingBackRef.current = false;
      return;
    }
    const hist = focusHistoryRef.current;
    if (hist[hist.length - 1] !== selectedId) {
      hist.push(selectedId);
      if (hist.length > 100) hist.splice(0, hist.length - 100);
    }
  }, [selectedId]);

  // Select a free background shape / container (Tier 4 items 23 + 22): clear the node / edge / overlay
  // channels (mutual exclusion) and set the shape as the active object.
  const selectShape = useCallback(
    (id: string) => {
      setMenu(null);
      setLinkingFrom(null);
      selectOnly(null);
      fireSelect(null);
      clearEdgeSelection();
      clearOverlaySelection();
      setSelectedShapeId(id);
    },
    [selectOnly, fireSelect, clearEdgeSelection, clearOverlaySelection],
  );

  // Mirror React Flow's own selection (marquee drag-select + Shift/Ctrl-click) into our set. Guarded
  // by a set-equality check so the round-trip with the selection-flag effect can't loop: once the
  // flags match the set, RF re-fires this with the same ids and we bail.
  const commitSelectionNodes = useCallback(
    (selNodes: { id: string }[]) => {
      const ids = new Set(selNodes.map((n) => n.id));
      const cur = selectedIdsRef.current;
      if (ids.size === cur.size && [...ids].every((x) => cur.has(x))) return;
      if (ids.size > 0) {
        // node selection is mutually exclusive with edge + overlay + shape
        clearEdgeSelection();
        clearOverlaySelection();
        setSelectedShapeId(null);
      }
      setSelectedIds(ids);
      // Keep the anchor if it's still selected, else adopt the most-recently-selected node.
      const anchor =
        selectedRef.current && ids.has(selectedRef.current)
          ? selectedRef.current
          : (selNodes[selNodes.length - 1]?.id ?? null);
      setSelectedId(anchor);
      fireSelect(anchor);
    },
    [fireSelect, clearEdgeSelection, clearOverlaySelection],
  );

  const onSelectionChange = useCallback(
    ({ nodes: selNodes }: { nodes: { id: string }[] }) => {
      if (marqueeActiveRef.current || rfStore.getState().userSelectionActive) {
        pendingMarqueeRef.current = selNodes;
        return;
      }
      commitSelectionNodes(selNodes);
    },
    [commitSelectionNodes, rfStore],
  );

  // Push the current undo/redo depths up so the Row-1 undo/redo buttons can live-enable/disable (#8).
  const reportHistory = useCallback(() => {
    const h = historyRef.current;
    onHistoryRef.current?.(h.past.length > 0, h.future.length > 0);
  }, []);

  // Apply a pure op: persist + re-render; optionally enter edit on the resulting node.
  const apply = useCallback(
    (result: OpResult, edit = false, animate = false, coalesceKey?: string) => {
      // View mode: every canvas edit funnels through here — let folds through, drop the rest whole
      // (including its selection, which may name a node the blocked op would have created).
      if (
        readOnlyRef.current &&
        result.doc !== docRef.current &&
        !onlyFoldsChanged(docRef.current, result.doc)
      ) {
        onHintRef.current?.(t("canvas.hint.viewOnly"));
        return;
      }
      if (result.doc !== docRef.current) {
        // Coalesce repeated same-key edits within a short window into one undo step (S4): on a matching
        // key inside COALESCE_MS, skip pushing a snapshot (the pre-spree doc is already on top of `past`).
        const now = Date.now();
        const prevCoalesce = coalesceRef.current;
        const coalesce =
          coalesceKey !== undefined &&
          prevCoalesce?.key === coalesceKey &&
          now - prevCoalesce.at < COALESCE_MS;
        if (!coalesce) {
          // Snapshot the old doc + the anchor selected with it, so undo restores the selection.
          historyRef.current = record(historyRef.current, {
            doc: docRef.current,
            anchor: selectedRef.current,
          });
          reportHistory();
        }
        // Track the key for the next click; a non-keyed apply clears it, breaking the coalesce chain.
        coalesceRef.current = coalesceKey !== undefined ? { key: coalesceKey, at: now } : null;
        sync(result.doc, result.selectId, animate);
        onChangeRef.current?.(result.doc);
      }
      if (result.selectId !== undefined) {
        selectOnly(result.selectId);
        fireSelect(result.selectId);
        if (edit) {
          setEditSeed(null); // a new node seeds with its (empty) topic, not a leftover typed char
          setLiveEdit(false);
          setEditingId(result.selectId);
          justAddedRef.current = result.selectId; // discardable if left empty (Escape / click-away)
        }
      }
    },
    [sync, fireSelect, selectOnly, reportHistory],
  );

  // Enter inline edit for a node; `seed` is the character to start typing with (type-to-edit),
  // or null for a normal edit (seed the existing topic + select all).
  const startEdit = useCallback((id: string, seed: string | null = null) => {
    if (readOnlyRef.current) {
      onHintRef.current?.(t("canvas.hint.viewOnly"));
      return;
    }
    suppressCommitRef.current = null; // a fresh edit is never a leftover slash-command suppression
    setLiveEdit(false);
    setEditSeed(seed);
    setEditingId(id);
  }, []);

  // Live IME / direct-input handoff from the standby capture element: enters edit mode without
  // overwriting the live DOM buffer or resetting focus/selection.
  const startLiveEdit = useCallback((id: string) => {
    if (readOnlyRef.current) {
      onHintRef.current?.(t("canvas.hint.viewOnly"));
      return;
    }
    suppressCommitRef.current = null;
    setEditSeed(null);
    setLiveEdit(true);
    setEditingId(id);
  }, []);

  // Undo/redo restore a snapshot (doc + its selection anchor) without recording it. Passing the anchor
  // as sync's nextSelected re-selects it — and re-fires it to the inspector — so undo restores what was
  // selected, not just the structure (MindManager-style). The anchor may be absent in the restored doc
  // (it's just not highlighted then), so this is safe.
  const restore = useCallback(
    (snap: DocSnapshot) => {
      sync(snap.doc, snap.anchor);
      // selectOnly drives the React selection STATE (not just the imperative ref sync writes) — without
      // it the state→ref mirror (useLatestRef) reverts the anchor on the next render, so the highlight,
      // the StatusBar count, and the next keyboard op would all stay on the pre-undo node.
      selectOnly(snap.anchor);
      fireSelect(snap.anchor);
      onChangeRef.current?.(snap.doc);
    },
    [sync, selectOnly, fireSelect],
  );
  const undoAction = useCallback(() => {
    if (readOnlyRef.current) return; // View mode: history is frozen with the map
    coalesceRef.current = null; // an undo breaks any open coalesce chain (S4)
    const r = undoHistory(historyRef.current, { doc: docRef.current, anchor: selectedRef.current });
    if (r) {
      historyRef.current = r.history;
      reportHistory();
      restore(r.value);
    }
  }, [restore, reportHistory]);
  const redoAction = useCallback(() => {
    if (readOnlyRef.current) return; // View mode: history is frozen with the map
    coalesceRef.current = null; // a redo breaks any open coalesce chain (S4)
    const r = redoHistory(historyRef.current, { doc: docRef.current, anchor: selectedRef.current });
    if (r) {
      historyRef.current = r.history;
      reportHistory();
      restore(r.value);
    }
  }, [restore, reportHistory]);

  // Discard a just-created node that was left empty (no text, no children) — e.g. Tab/Enter spawned it
  // and the user pressed Escape or clicked away without typing. Removes ONLY that node from the current
  // doc (so any text committed onto a sibling in the same gesture — e.g. Enter, which commits the prior
  // node then adds this one — is preserved), then pops the add's snapshot so create+discard nets to
  // nothing in undo, and re-selects what was selected before the add — the way MindManager drops an
  // abandoned new topic. Returns false (caller leaves it be) if it isn't empty.
  const discardJustAdded = useCallback(
    (id: string): boolean => {
      coalesceRef.current = null; // popping the add's snapshot must not be coalesced into (S4)
      const node = findNodeOrCalloutAsMapNode(docRef.current, id);
      if (!node || node.topic.trim() || node.children.length > 0) return false;
      const r = removeAny(docRef.current, id);
      if (r.doc === docRef.current) return false; // couldn't remove (shouldn't happen for a non-root)
      const past = historyRef.current.past;
      const anchor = past.length > 0 ? past[past.length - 1].anchor : (r.selectId ?? null);
      if (past.length > 0)
        historyRef.current = { past: past.slice(0, -1), future: historyRef.current.future };
      reportHistory();
      sync(r.doc, anchor);
      selectOnly(anchor);
      fireSelect(anchor);
      onChangeRef.current?.(r.doc);
      return true;
    },
    [sync, selectOnly, fireSelect, reportHistory],
  );

  // Where a dragged topic would land: the node whose box contains the dragged node's centre (excluding
  // the dragged node + its own subtree), plus WHERE within it — the top quarter inserts the dragged
  // node as a sibling *before* the target, the bottom quarter *after* it, the broad middle nests it as
  // a *child* (the same band rule the outline panel uses, via outlineDropWhere). The root has no parent,
  // so before/after collapses to child there. Single source of truth for the live indicator + the drop.
  const findDropTarget = useCallback(
    (dragId: string, dropPos: { x: number; y: number }) => {
      const sel = selectedIdsRef.current;
      const movingIds = sel.size > 1 && sel.has(dragId) ? [...sel] : [dragId];
      const excluded = new Set<string>();
      for (const mid of movingIds) {
        for (const sid of subtreeIds(findAnyNode(docRef.current, mid))) excluded.add(sid);
      }
      return resolveDropTarget(getNodes(), dragId, excluded, dropPos, docRef.current.root.id);
    },
    [getNodes],
  );

  // Live drop-target highlight while dragging (skipped in free-canvas mode, where a drag just moves
  // the node). The exact node this resolves is the one handleDragStop will re-parent under.
  // The dragged box + the other nodes' boxes, for free-canvas alignment snapping. Pulled from the live
  // React Flow nodes (measured sizes), excluding the dragged node.
  const snapFor = useCallback(
    (dragId: string, dragPos: { x: number; y: number }) => {
      const nodes = getNodes();
      const dn = nodes.find((n) => n.id === dragId);
      const w = dn?.measured?.width ?? 0;
      const h = dn?.measured?.height ?? 0;
      const others = nodes
        .filter((n) => n.id !== dragId && n.measured?.width && n.measured?.height)
        .map((n) => ({
          x: n.position.x,
          y: n.position.y,
          w: n.measured?.width ?? 0,
          h: n.measured?.height ?? 0,
        }));
      return computeSnap({ x: dragPos.x, y: dragPos.y, w, h }, others);
    },
    [getNodes],
  );

  const handleDrag = useCallback(
    (dragId: string, dragPos: { x: number; y: number }) => {
      if (docRef.current.meta?.freeform) {
        setDropTargetId(null);
        setDropPreview(null);
        setDragGhost(null);
        // A group drag moves the whole selection together (React Flow does the visual move); skip the
        // single-node alignment guides — they'd only track the cursor node, not the group.
        const ids = selectedIdsRef.current;
        if (ids.size > 1 && ids.has(dragId)) {
          setGuides([]);
          return;
        }
        // Preview alignment guides while dragging; the node itself snaps into place on release (below).
        setGuides(snapFor(dragId, dragPos).guides);
        return;
      }
      // Callout root drag: show ghost chip and highlight any OTHER topic hovered for reparenting;
      // dropping in empty space repositions (dx, dy) relative to the current host.
      const calloutHit = locateInCallouts(docRef.current, dragId);
      if (calloutHit?.kind === "callout") {
        const live = getNodes();
        const dragNode = live.find((n) => n.id === dragId);
        const dragW = dragNode?.measured?.width ?? dragNode?.initialWidth ?? 0;
        const dragH = dragNode?.measured?.height ?? dragNode?.initialHeight ?? 0;
        setDragGhost({
          x: dragPos.x,
          y: dragPos.y,
          w: dragW,
          label: calloutHit.callout.text,
          count: 1,
        });
        const excluded = collectCalloutSubtreeIds(calloutHit.callout);
        excluded.add(calloutHit.host.id);
        const cx = dragPos.x + dragW / 2;
        const cy = dragPos.y + dragH / 2;
        const reparentTarget = findDirectHitNode(live, cx, cy, excluded);
        setDropTargetId(reparentTarget ? reparentTarget.id : null);
        setDropPreview(null);
        return;
      }
      // Floating topic root drag: moves the live floating node directly under the cursor (no ghost
      // chip, no 84px proximity halo); only highlight a target when dragged squarely ON another topic
      // box to re-attach it.
      if ((docRef.current.floatingTopics ?? []).some((f) => f.id === dragId)) {
        setDragGhost(null);
        setDropPreview(null);
        const live = getNodes();
        const dragNode = live.find((n) => n.id === dragId);
        const cx = dragPos.x + (dragNode?.measured?.width ?? dragNode?.initialWidth ?? 0) / 2;
        const cy = dragPos.y + (dragNode?.measured?.height ?? dragNode?.initialHeight ?? 0) / 2;
        const excluded = new Set(subtreeIds(findAnyNode(docRef.current, dragId)));
        const directTarget = findDirectHitNode(live, cx, cy, excluded);
        setDropTargetId(directTarget ? directTarget.id : null);
        return;
      }
      // Tree mode: MindManager-style static tree + floating ghost chip + blue branch-stub preview.
      const live = getNodes();
      const dragNode = live.find((n) => n.id === dragId);
      const dragW = dragNode?.measured?.width ?? 0;
      const sel = selectedIdsRef.current;
      const count = sel.size > 1 && sel.has(dragId) ? sel.size : 1;
      const draggedTopic = findNodeOrCalloutAsMapNode(docRef.current, dragId)?.topic ?? "";
      setDragGhost({ x: dragPos.x, y: dragPos.y, w: dragW, label: draggedTopic, count });
      const dragCx = dragPos.x + dragW / 2;
      const rootNode = live.find((n) => n.id === docRef.current.root.id);
      const rootCx = rootNode ? rootNode.position.x + (rootNode.measured?.width ?? 0) / 2 : 0;
      const t = findDropTarget(dragId, dragPos);
      if (t) {
        const targetNode = live.find((n) => n.id === t.id);
        const td = targetNode?.data as
          | { tipSide?: DropPreviewSpec["side"]; tipLeft?: boolean }
          | undefined;
        const side: DropPreviewSpec["side"] =
          t.id === docRef.current.root.id
            ? directionRef.current === "org-down"
              ? "bottom"
              : directionRef.current === "org-up"
                ? "top"
                : directionRef.current === "left"
                  ? "left"
                  : directionRef.current === "right"
                    ? "right"
                    : dragCx < rootCx
                      ? "left"
                      : "right"
            : (td?.tipSide ?? (td?.tipLeft ? "left" : "right"));
        setDropTargetId(t.where === "child" ? t.id : null);
        setDropPreview({ id: t.id, where: t.where, side });
        return;
      }
      // Two-sided map: dragging a main branch across the central topic into empty space previews
      // attaching to the central topic on the opposite side.
      if (directionRef.current === "side") {
        const idx = docRef.current.root.children.findIndex((c) => c.id === dragId);
        if (idx >= 0 && rootNode) {
          const curSide =
            docRef.current.root.children[idx].side ??
            assignSides(docRef.current.root.children)[idx];
          const droppedSide: "left" | "right" = dragCx >= rootCx ? "right" : "left";
          if (droppedSide !== curSide) {
            setDropTargetId(docRef.current.root.id);
            setDropPreview({ id: docRef.current.root.id, where: "child", side: droppedSide });
            return;
          }
        }
      }
      setDropTargetId(null);
      setDropPreview(null);
    },
    [findDropTarget, snapFor, getNodes],
  );

  // Drag a node onto another to re-parent it; an invalid/empty drop snaps it back. In free-canvas
  // mode a drag instead persists the node's new (alignment-snapped) position (no re-parenting).
  const handleDragStop = useCallback(
    (
      dragId: string,
      dropPos: { x: number; y: number },
      mods?: { shift?: boolean; ctrl?: boolean },
    ) => {
      setDragGhost(null);
      setDropTargetId(null);
      setDropPreview(null);
      // Callout root drop: reparent if dropped squarely onto a different topic, otherwise persist
      // the new (dx, dy) offset relative to its host's top-centre (works in both tree & freeform).
      const calloutHit = locateInCallouts(docRef.current, dragId);
      if (calloutHit?.kind === "callout") {
        setGuides([]);
        const live = getNodes();
        const dragNode = live.find((n) => n.id === dragId);
        const dragW = dragNode?.measured?.width ?? dragNode?.initialWidth ?? 0;
        const dragH = dragNode?.measured?.height ?? dragNode?.initialHeight ?? 0;
        const cx = dropPos.x + dragW / 2;
        const cy = dropPos.y + dragH / 2;
        const excluded = collectCalloutSubtreeIds(calloutHit.callout);
        excluded.add(calloutHit.host.id);
        const reparentTarget = findDirectHitNode(live, cx, cy, excluded);
        if (reparentTarget) {
          apply(reparentCalloutHost(docRef.current, dragId, reparentTarget.id));
          return;
        }
        const hostNode = live.find((n) => n.id === calloutHit.host.id);
        if (hostNode) {
          const hostW = hostNode.measured?.width ?? hostNode.initialWidth ?? 0;
          const hostCx = hostNode.position.x + hostW / 2;
          const dx = Math.round(cx - hostCx);
          const dy = Math.round(dropPos.y + dragH - hostNode.position.y);
          const r = moveCalloutById(docRef.current, dragId, dx, dy);
          if (r.doc !== docRef.current) apply(r);
          else sync(docRef.current);
          return;
        }
        sync(docRef.current);
        return;
      }
      if (docRef.current.meta?.freeform) {
        setGuides([]);
        // Group drag: the whole selection moved together, so persist EVERY selected node's new
        // position (read live off the React Flow nodes, which onNodesChange kept in step) in one undo
        // step — otherwise only the cursor node would stick and the rest would snap back to layout.
        const ids = selectedIdsRef.current;
        if (ids.size > 1 && ids.has(dragId)) {
          const live = getNodes();
          const positions = [...ids]
            .map((id) => {
              const n = live.find((m) => m.id === id);
              if (!n || findAnyNode(docRef.current, id)?.locked) return null;
              return { id, x: n.position.x, y: n.position.y };
            })
            .filter((p): p is { id: string; x: number; y: number } => p !== null);
          if (positions.length > 0) apply(setNodePositions(docRef.current, positions));
          return;
        }
        // A locked node is draggable:false so this rarely fires, but guard the write anyway.
        if (findAnyNode(docRef.current, dragId)?.locked) return;
        const snap = snapFor(dragId, dropPos);
        apply(setNodePos(docRef.current, dragId, snap.x, snap.y));
        return;
      }
      // Floating topic root drop: re-attach ONLY when dropped squarely onto another topic's box;
      // everywhere else (even right beside a branch), persist its new free position(s).
      const floatingIds = new Set((docRef.current.floatingTopics ?? []).map((f) => f.id));
      if (floatingIds.has(dragId)) {
        setGuides([]);
        const live = getNodes();
        const dragNode = live.find((n) => n.id === dragId);
        const dragW = dragNode?.measured?.width ?? dragNode?.initialWidth ?? 0;
        const dragH = dragNode?.measured?.height ?? dragNode?.initialHeight ?? 0;
        const cx = dropPos.x + dragW / 2;
        const cy = dropPos.y + dragH / 2;
        const sel = selectedIdsRef.current;
        const movingIds = sel.size > 1 && sel.has(dragId) ? [...sel] : [dragId];
        const excluded = new Set<string>();
        for (const mid of movingIds) {
          for (const sid of subtreeIds(findAnyNode(docRef.current, mid))) excluded.add(sid);
        }
        const directTarget = findDirectHitNode(live, cx, cy, excluded);
        if (directTarget) {
          if (mods?.ctrl) {
            const node = findAnyNode(docRef.current, dragId);
            const c = node
              ? addSubtreeAny(docRef.current, directTarget.id, [node])
              : { doc: docRef.current };
            if (c.doc !== docRef.current) apply(c);
            else sync(docRef.current);
            return;
          }
          const r =
            sel.size > 1 && sel.has(dragId)
              ? moveSelectionInTree(docRef.current, [...sel], dragId, directTarget.id, "child")
              : moveInTree(docRef.current, dragId, directTarget.id, "child");
          if (r.doc !== docRef.current) apply(r);
          else sync(docRef.current);
          return;
        }
        if (sel.size > 1 && sel.has(dragId)) {
          const byId = new Map(live.map((n) => [n.id, n]));
          const positions = [...sel]
            .filter((id) => floatingIds.has(id) && !findAnyNode(docRef.current, id)?.locked)
            .map((id) => {
              const n = byId.get(id);
              if (!n) return null;
              const p = id === dragId ? dropPos : n.position;
              return { id, x: Math.round(p.x), y: Math.round(p.y) };
            })
            .filter((p): p is { id: string; x: number; y: number } => p !== null);
          if (positions.length > 0) {
            apply(setNodePositions(docRef.current, positions));
            return;
          }
        }
        if (!findAnyNode(docRef.current, dragId)?.locked) {
          apply(setNodePos(docRef.current, dragId, Math.round(dropPos.x), Math.round(dropPos.y)));
          return;
        }
        sync(docRef.current);
        return;
      }
      // Tree mode: nest as a child (centre) or reorder as a sibling before/after the target (edges).
      const t = findDropTarget(dragId, dropPos);
      // In two-sided ("side") layout, determine which half of the root the drop landed on so
      // dragging a main branch across the central topic switches its side directly (MindManager-style)
      // without flipping any sibling branches.
      const isTwoSided = directionRef.current === "side";
      const preSides = isTwoSided
        ? new Map(
            docRef.current.root.children.map((c, i) => [
              c.id,
              c.side ?? assignSides(docRef.current.root.children)[i],
            ]),
          )
        : null;
      const dropSideOfRoot = (): "left" | "right" | null => {
        if (!isTwoSided) return null;
        const live = getNodes();
        const rootNode = live.find((n) => n.id === docRef.current.root.id);
        const dragNode = live.find((n) => n.id === dragId);
        if (!rootNode) return null;
        const rootCx = rootNode.position.x + (rootNode.measured?.width ?? 0) / 2;
        const dragCx = dropPos.x + (dragNode?.measured?.width ?? 0) / 2;
        return dragCx >= rootCx ? "right" : "left";
      };
      const pinRootChildrenSide = (
        baseDoc: MindMapDoc,
        movedIds: ReadonlySet<string>,
        desiredSide: "left" | "right",
      ): MindMapDoc => {
        const next = structuredClone(baseDoc);
        let changed = false;
        for (const child of next.root.children) {
          const desired = movedIds.has(child.id)
            ? desiredSide
            : (child.side ?? preSides?.get(child.id));
          if (desired && child.side !== desired) {
            child.side = desired;
            changed = true;
          }
        }
        return changed ? next : baseDoc;
      };
      const sel = selectedIdsRef.current;
      const movedIds = new Set(sel.size > 1 && sel.has(dragId) ? [...sel] : [dragId]);
      if (!t) {
        // Shift+drop on empty canvas DETACHES the branch to a floating topic right where released
        // (MindManager's drag-out-to-detach) instead of snapping back.
        if (mods?.shift && dragId !== docRef.current.root.id) {
          const d = detachBranchAt(docRef.current, dragId, dropPos, detachBranch);
          if (d.doc !== docRef.current) {
            apply(d);
            return;
          }
        }
        // Two-sided map: dropping a main branch on empty canvas across the central topic moves
        // ONLY the dragged branch(es) to that side while keeping every other branch put.
        if (isTwoSided && preSides?.has(dragId)) {
          const droppedSide = dropSideOfRoot();
          const curSide = preSides.get(dragId);
          if (droppedSide && droppedSide !== curSide) {
            const nextDoc = pinRootChildrenSide(docRef.current, movedIds, droppedSide);
            if (nextDoc !== docRef.current) {
              apply({ doc: nextDoc, selectId: dragId });
              return;
            }
          }
        }
        sync(docRef.current); // no valid target → snap back to the computed layout
        return;
      }
      // Ctrl/⌘+drop COPIES the branch (fresh ids) as a child of the target instead of moving it —
      // the original stays put (the re-layout after apply snaps it back to its computed position).
      if (mods?.ctrl && dragId !== docRef.current.root.id) {
        const node = findNodeOrCalloutAsMapNode(docRef.current, dragId);
        const c = node ? addSubtreeAny(docRef.current, t.id, [node]) : { doc: docRef.current };
        if (c.doc !== docRef.current) apply(c);
        else sync(docRef.current);
        return;
      }
      // Group drag: when the grabbed node is part of a multi-selection, move every selected branch to
      // the target in one undo step (previously only the grabbed node moved — a silent surprise).
      const r =
        sel.size > 1 && sel.has(dragId)
          ? moveSelectionInTree(docRef.current, [...sel], dragId, t.id, t.where)
          : moveInTree(docRef.current, dragId, t.id, t.where);
      // In two-sided layout, dropping onto the root or before/after a main branch also pins the
      // moved main branch(es) to that target side so they land where dropped instead of snapping back.
      let finalDoc = r.doc;
      if (isTwoSided) {
        const targetSide =
          t.id === docRef.current.root.id
            ? dropSideOfRoot()
            : t.where !== "child"
              ? (preSides?.get(t.id) ?? null)
              : null;
        if (targetSide) {
          finalDoc = pinRootChildrenSide(finalDoc, movedIds, targetSide);
        }
      }
      if (finalDoc !== docRef.current) apply({ ...r, doc: finalDoc });
      else sync(docRef.current); // snap back to the computed layout
    },
    [apply, sync, findDropTarget, snapFor, getNodes],
  );

  // Keyboard-friendly selection: select the target without resetting zoom; pan only if off-screen.
  const selectNodeById = useCallback(
    (id: string) => {
      const n = getNodes().find((m) => m.id === id);
      if (!n) return;
      selectOnly(id);
      fireSelect(id);
      const rect = canvasElRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const vp = getViewport();
      const w = n.measured?.width ?? n.initialWidth ?? 0;
      const h = n.measured?.height ?? n.initialHeight ?? 0;
      const sx1 = n.position.x * vp.zoom + vp.x;
      const sy1 = n.position.y * vp.zoom + vp.y;
      const sx2 = (n.position.x + w) * vp.zoom + vp.x;
      const sy2 = (n.position.y + h) * vp.zoom + vp.y;
      const pad = 40;
      if (sx1 < pad || sy1 < pad || sx2 > rect.width - pad || sy2 > rect.height - pad) {
        setCenter(n.position.x + w / 2, n.position.y + h / 2, {
          zoom: vp.zoom,
          duration: reducedMotionRef.current ? 0 : 120,
        });
      }
    },
    [getNodes, getViewport, fireSelect, setCenter, selectOnly],
  );

  // Centre + select a node by id (shared by the imperative handle and the in-map jump links).
  const focusNodeById = useCallback(
    (id: string) => {
      const n = getNodes().find((m) => m.id === id);
      if (!n) return;
      selectOnly(id);
      fireSelect(id);
      const w = n.measured?.width ?? 0;
      const h = n.measured?.height ?? 0;
      setCenter(n.position.x + w / 2, n.position.y + h / 2, {
        zoom: 1,
        duration: reducedMotionRef.current ? 0 : motion.dur.fit,
      });
    },
    [getNodes, fireSelect, setCenter, selectOnly],
  );

  // Cinematic framing: animate the camera to fit a node's whole SUBTREE (zoom + pan), the building
  // block of the cinematic guided walk — stepping root→child→leaf progressively zooms in, Prezi-style.
  // Uses React Flow's fitView node filter so the zoom level adapts to the branch's on-screen size.
  const frameBranch = useCallback(
    (id: string, opts?: { duration?: number; padding?: number }) => {
      const node = findAnyNode(docRef.current, id);
      if (!node) return;
      selectOnly(id);
      fireSelect(id);
      const ids = [...subtreeIds(node)].map((nid) => ({ id: nid }));
      fitView({
        nodes: ids,
        duration: reducedMotionRef.current ? 0 : (opts?.duration ?? motion.dur.fit),
        padding: opts?.padding ?? 0.2,
      });
    },
    [fitView, selectOnly, fireSelect],
  );

  // Editing API for the topic nodes. Commits arrive as raw contenteditable HTML; sanitise to a
  // safe inline subset, derive the plain-text fallback, and store both — topicRich is dropped
  // when the text carries no formatting, so plain topics stay tidy.
  const editingApi = useMemo(() => {
    const parse = (html: string) => {
      const clean = sanitizeRich(html);
      return { rich: hasFormatting(clean) ? clean : undefined, plain: richToPlain(clean) };
    };
    const changed = (n: MapNode | null, rich: string | undefined, plain: string) =>
      !!n && (n.topic !== plain || (n.topicRich ?? undefined) !== rich);
    return {
      editingId,
      seed: editSeed,
      liveEdit,
      readOnly,
      rootAddSides: (direction === "org-down"
        ? "bottom"
        : direction === "org-up"
          ? "top"
          : direction === "left"
            ? "left"
            : direction === "right"
              ? "right"
              : "both") as "both" | "right" | "left" | "bottom" | "top",
      beginEdit: (id: string) => startEdit(id),
      beginLiveEdit: (id: string) => startLiveEdit(id),
      // MindManager-style 4-way selection-frame ＋ tabs: add child / sibling before / sibling
      // after / parent topic and drop straight into editing the newly created topic.
      addChild: (id: string, side?: "left" | "right") => {
        const d = docRef.current;
        const label = id === d.root.id ? t("canvas.topic.main") : t("canvas.topic.sub");
        const r = addChildAny(d, id, label);
        if (side && id === d.root.id && directionRef.current === "side" && r.selectId) {
          const pinned = setNodeSide(r.doc, r.selectId, side);
          apply({ ...r, doc: pinned.doc }, true);
        } else {
          apply(r, true);
        }
      },
      addSibling: (id: string) => {
        const d = docRef.current;
        const isMain = id === d.root.id || findParent(d, id)?.id === d.root.id;
        apply(
          addSiblingAny(d, id, isMain ? t("canvas.topic.main") : t("canvas.topic.sub"), false),
          true,
        );
      },
      addSiblingBefore: (id: string) => {
        const d = docRef.current;
        const isMain = id === d.root.id || findParent(d, id)?.id === d.root.id;
        apply(
          addSiblingAny(d, id, isMain ? t("canvas.topic.main") : t("canvas.topic.sub"), true),
          true,
        );
      },
      addParent: (id: string) => {
        const d = docRef.current;
        if (id === d.root.id) return;
        const isMain = findParent(d, id)?.id === d.root.id;
        apply(
          insertParentAny(d, id, isMain ? t("canvas.topic.main") : t("canvas.topic.sub")),
          true,
        );
      },
      // Escape leaves edit mode: existing / selected-created topics revert to their committed/default
      // text (never discarding the topic), while suppressing any unmount blur so cancelled text cannot
      // race-commit. A brand-new inline-edited node (e.g. double-click empty floating topic) still
      // discards if left empty.
      cancelEdit: (html?: string) => {
        const id = editingRef.current;
        if (id) suppressCommitRef.current = id;
        setEditingId(null);
        setEditSeed(null);
        setLiveEdit(false);
        const wasJustAdded = !!id && id === justAddedRef.current;
        justAddedRef.current = null;
        if (!id || !wasJustAdded) return; // existing or selected-created node → revert, keep selected
        const { rich, plain } = parse(html ?? "");
        if (!plain.trim()) {
          discardJustAdded(id);
          return;
        }
        const n = findNodeOrCalloutAsMapNode(docRef.current, id);
        if (changed(n, rich, plain)) apply(renameAny(docRef.current, id, rich, plain));
      },
      commitEdit: (id: string, html: string) => {
        // Ignore a stray unmount blur after Escape, Enter, Insert, or a slash command already handled
        // this edit session.
        if (suppressCommitRef.current === id) {
          suppressCommitRef.current = null;
          justAddedRef.current = null;
          return;
        }
        suppressCommitRef.current = id;
        setEditingId(null);
        setEditSeed(null);
        setLiveEdit(false);
        const { rich, plain } = parse(html);
        // Click-away (blur) that leaves a just-created inline node empty discards it.
        const wasJustAdded = id === justAddedRef.current;
        justAddedRef.current = null;
        if (wasJustAdded && !plain.trim() && discardJustAdded(id)) return;
        const n = id ? findNodeOrCalloutAsMapNode(docRef.current, id) : null;
        if (changed(n, rich, plain)) apply(renameAny(docRef.current, id, rich, plain));
      },
      commitAndAddChild: (id: string, html: string) => {
        suppressCommitRef.current = id;
        setEditingId(null);
        setEditSeed(null);
        setLiveEdit(false);
        justAddedRef.current = null;
        let d = docRef.current;
        const n = findNodeOrCalloutAsMapNode(d, id);
        const { rich, plain } = parse(html);
        if (changed(n, rich, plain)) d = renameAny(d, id, rich, plain).doc;
        const label = id === d.root.id ? t("canvas.topic.main") : t("canvas.topic.sub");
        apply(addChildAny(d, id, label), false);
      },
      toggleCollapse: (id: string) => apply(toggleCollapseAny(docRef.current, id)),
      // On-canvas wrap-width grip (10b Layer 2): merge a maxWidth onto the node's style. Coalesced by
      // node id so an entire drag collapses into ONE undo step (like a slider spree, S4).
      setWrapWidth: (id: string, maxWidth: string) =>
        apply(mergeStyleAny(docRef.current, id, { maxWidth }), false, false, `wrap:${id}`),
      resizeImage: (id: string, width: number, height: number) => {
        measuredCacheRef.current.delete(id);
        apply(resizeImageAny(docRef.current, id, width, height), false, false, `img:${id}`);
      },
      // Follow a node's hyperlink: jump within the map (#node=), open another map (#map=), or
      // open an external URL in a new tab. Dangerous schemes are refused (the app-wide XSS guard).
      openLink: (url: string) => {
        const link = classifyLink(url);
        if (link.kind === "node") focusNodeById(link.id);
        else if (link.kind === "map") onMapLinkRef.current?.(link.id, link.nodeId);
        else if (!isDangerousUrl(link.url)) window.open(link.url, "_blank", "noopener,noreferrer");
      },
      // Click the on-canvas pie to step a leaf task's completion (0→25→50→75→100→0). A rapid spree on
      // the same node coalesces into one undo (S4) via the progress:id key.
      cycleProgress: (id: string) => {
        const n = findNodeOrCalloutAsMapNode(docRef.current, id);
        if (n)
          apply(
            setProgressAny(docRef.current, id, nextProgressLevel(n.task?.progress ?? 0)),
            false,
            false,
            `progress:${id}`,
          );
      },
      cycleTask: (id: string) => {
        const n = findNodeOrCalloutAsMapNode(docRef.current, id);
        if (n)
          apply(
            setProgressAny(docRef.current, id, cycleTaskProgress(n.task?.progress)),
            false,
            false,
            `progress:${id}`,
          );
      },
      // Click the on-canvas priority chip to step priority: none → High → Med → Low → none.
      cyclePriority: (id: string) => {
        const n = findNodeOrCalloutAsMapNode(docRef.current, id);
        if (n)
          apply(
            setPriorityAny(docRef.current, id, cyclePriority(n.task?.priority)),
            false,
            false,
            `priority:${id}`,
          );
      },
      cycleMarker: (id: string, marker: string) => {
        apply(cycleMarkerAny(docRef.current, id, marker), false, false, `marker:${id}`);
      },
      // Click the node's 📝 indicator → select it, open Notes tab, and focus the note editor.
      openNote: (id: string) => openAndFocusNote(id),
      // Drop a marker dragged from the palette onto a node — toggles it on that topic.
      dropMarker: (id: string, marker: string) => apply(toggleIconAny(docRef.current, id, marker)),
      // Slash `/` command menu: the "/query" lives only in the uncommitted editor buffer, so leave edit
      // mode WITHOUT committing (the node keeps its real committed topic — empty for a fresh node) and
      // suppress the unmount blur, then apply the picked command's effect in one undo step. Add-commands
      // re-enter edit on the new node (apply select=true); the rest just stamp the attribute.
      runSlashCommand: (id: string, commandId: string) => {
        const d = docRef.current;
        suppressCommitRef.current = id;
        setEditingId(null);
        setEditSeed(null);
        justAddedRef.current = null;
        switch (commandId) {
          case "child":
            apply(
              addChild(d, id, id === d.root.id ? t("canvas.topic.main") : t("canvas.topic.sub")),
              true,
            );
            return;
          case "sibling": {
            const isMain = id === d.root.id || findParent(d, id)?.id === d.root.id;
            apply(addSibling(d, id, isMain ? t("canvas.topic.main") : t("canvas.topic.sub")), true);
            return;
          }
          case "todo":
            apply(setProgress(d, id, 0));
            return;
          case "done":
            apply(setProgress(d, id, 100));
            return;
          case "due-today":
            apply(setDue(d, id, todayISO()));
            return;
          case "priority-high":
            apply(setPriority(d, id, PRIORITY_LEVELS[0]));
            return;
          case "boundary":
            apply(groupBranch(d, id));
            return;
          case "marker-star":
            apply(toggleMarkerAny(d, id, "⭐"));
            return;
          case "note":
            // No doc mutation — select the node, open Notes tab, and focus the note editor.
            openAndFocusNote(id);
            return;
          default:
            break; // unknown id: nothing to do (the "/query" buffer is discarded on unmount)
        }
      },
      // `[[`/`@` link autocomplete: every named topic in this map (tree + floating), minus the one being
      // edited (no self-link). The picker inserts the label into the text + attaches the link.
      linkCandidates: (excludeId: string) => {
        const out: LinkCandidate[] = [];
        const walk = (n: MapNode) => {
          if (n.id !== excludeId && n.topic.trim())
            out.push({ id: n.id, label: n.topic, link: `#node=${n.id}`, kind: "node" });
          for (const c of n.children) walk(c);
        };
        walk(docRef.current.root);
        for (const f of docRef.current.floatingTopics ?? []) walk(f);
        return out;
      },
      // Attach an autocompleted link: the first link becomes the visible primary hyperlink (canvas 🔗),
      // any further ones its additional hyperlinks. Edit stays open — the user keeps typing the topic.
      addNodeLink: (id: string, link: string) => {
        const n = findNodeOrCalloutAsMapNode(docRef.current, id);
        apply(
          n?.hyperlink
            ? addHyperlinkAny(docRef.current, id, link)
            : setHyperlinkAny(docRef.current, id, link),
        );
      },
      // Inline #tag accelerator: every tag used anywhere in the map (incl. Callouts), for suggestions.
      tagCandidates: () => collectAllTags(docRef.current),
      // Commit an inline-picked tag: add it to the node's tags (works on regular, floating & Callouts).
      addNodeTag: (id: string, tag: string) => {
        const t = tag.trim();
        if (!t) return;
        const n = findNodeOrCalloutAsMapNode(docRef.current, id);
        const tags = n?.tags ?? [];
        if (tags.some((x) => x.toLowerCase() === t.toLowerCase())) return; // already tagged
        apply(setTagsAny(docRef.current, id, [...tags, t]));
      },
      // Native browser spell-check on the topic editors (view setting; off by default).
      spellcheck,
    };
  }, [
    editingId,
    editSeed,
    liveEdit,
    readOnly,
    direction,
    startEdit,
    startLiveEdit,
    apply,
    focusNodeById,
    openAndFocusNote,
    spellcheck,
    discardJustAdded,
  ]);

  // Inline relationship-label editing (double-click a cross-link). Mirrors the topic editing context.
  const linkEditApi = useMemo(
    () => ({
      editingId: editingLinkId,
      commit: (id: string, label: string) => {
        apply(setLinkLabel(docRef.current, id, label.trim()));
        setEditingLinkId(null);
      },
      cancel: () => setEditingLinkId(null),
      startEdit: (id: string) => {
        if (!readOnlyRef.current) setEditingLinkId(id);
      },
      // The on-canvas midpoint reshape handle (#1): set this relationship's perpendicular bow.
      setCurve: (id: string, curve: number) => apply(setLinkStyle(docRef.current, id, { curve })),
      // MindManager-style dual cubic-Bezier control handles: set independent source/target tangents.
      setHandles: (id: string, c1: { x: number; y: number }, c2: { x: number; y: number }) => {
        apply(setLinkHandles(docRef.current, id, c1, c2));
        fireSelectEdge(id);
      },
    }),
    [editingLinkId, apply, fireSelectEdge],
  );

  // Brace-map fork connectors — only in the brace layout; positions resolve in the overlay.
  const braces = useMemo<BraceGroup[]>(
    () => (direction === "brace" ? computeBraces(renderDoc) : []),
    [direction, renderDoc],
  );

  // Stable array refs for the boundary + summary overlays: the raw `?? []` fallback would mint a new
  // empty array on every render and defeat those components' React.memo. When the doc actually has
  // boundaries/summaries the ref is already stable (same doc → same array), so this only pins the
  // empty-case identity. The overlays are memoised, so a stable ref lets them skip unrelated renders.
  const boundaries = renderDoc.boundaries ?? EMPTY_BOUNDARIES;
  const summaries = renderDoc.summaries ?? EMPTY_SUMMARIES;

  // Empty-state coachmark (#1): when the map is just the bare root (≤1 topic), anchor a one-time
  // hint under it teaching the core add/rename gestures. Hidden once anything is added or edited.
  const showCoach =
    renderDoc.root.children.length === 0 &&
    !(renderDoc.floatingTopics?.length ?? 0) &&
    editingId === null &&
    !coachDismissed;

  // Stable overlay callbacks (deps: the stable `apply`) so the memoised Summaries aren't
  // re-rendered by a fresh inline closure every render. Each reads docRef.current for live state.
  // Summary labels edit IN PLACE on the canvas (Summaries owns the input; this just commits) — an
  const handleCommitBoundaryLabel = useCallback(
    (bid: string, next: string) => {
      apply(setBoundaryLabel(docRef.current, bid, next));
      setEditingBoundaryId(null);
      if (
        selectedOverlayRef.current?.kind === "boundary" &&
        selectedOverlayRef.current.id === bid
      ) {
        fireSelectOverlay({ kind: "boundary", id: bid });
      }
    },
    [apply, fireSelectOverlay],
  );

  // empty committed label removes the summary, same semantics as the old prompt.
  const handleCommitSummaryLabel = useCallback(
    (sid: string, next: string) => {
      const trimmed = next.trim();
      apply(
        trimmed ? setSummaryLabel(docRef.current, sid, next) : deleteSummary(docRef.current, sid),
      );
      setEditingSummaryId(null);
      if (selectedOverlayRef.current?.kind === "summary" && selectedOverlayRef.current.id === sid) {
        fireSelectOverlay(trimmed ? { kind: "summary", id: sid } : null);
      }
    },
    [apply, fireSelectOverlay],
  );

  // Keep node selection flags in sync with the selection set (no re-layout). Drives the highlight
  // for app-side selection changes (click, keyboard, focus); React Flow's own marquee/Ctrl-click
  // round-trips through onSelectionChange, which the equality guard there keeps from looping.
  useEffect(() => {
    setNodes((nds) =>
      nds.map((n) =>
        n.selected === selectedIds.has(n.id) ? n : { ...n, selected: selectedIds.has(n.id) },
      ),
    );
  }, [selectedIds, setNodes]);

  // Mirror the selected relationship into the edges' `selected` flag (drives the halo), the same way
  // the node effect above does — so app-side edge selection + the live RF click stay in lockstep.
  useEffect(() => {
    setEdges((eds) =>
      eds.map((e) =>
        e.selected === (e.id === selectedEdgeId) ? e : { ...e, selected: e.id === selectedEdgeId },
      ),
    );
  }, [selectedEdgeId, setEdges]);

  // Prune a dangling edge selection: if the selected link is gone (deleted, or pruned with a node, or
  // an undo/redo restored a doc without it), clear it so the inspector doesn't show a stale edge.
  useEffect(() => {
    if (selectedEdgeId && !(renderDoc.links ?? []).some((l) => l.id === selectedEdgeId)) {
      setSelectedEdgeId(null);
      onSelectEdgeRef.current?.(null);
    }
  }, [renderDoc, selectedEdgeId]);

  // Prune a dangling overlay selection: if the selected boundary/summary/callout is gone (deleted, a
  // node pruned its callout, or undo/redo restored a doc without it), clear it.
  useEffect(() => {
    const sel = selectedOverlay;
    if (!sel) return;
    const gone =
      sel.kind === "boundary"
        ? !(renderDoc.boundaries ?? []).some((b) => b.id === sel.id)
        : sel.kind === "summary"
          ? !(renderDoc.summaries ?? []).some((s) => s.id === sel.id)
          : !findAnyNode(renderDoc, sel.nodeId ?? "")?.callouts?.some((c) => c.id === sel.id);
    if (gone) {
      setSelectedOverlay(null);
      onSelectOverlayRef.current?.(null);
    }
  }, [renderDoc, selectedOverlay]);

  // Dismiss the empty-map coachmark permanently once the user enters edit mode by any path
  // (double-click, F2, type-to-edit, or the ＋ affordance) — it never nags again this session.
  useEffect(() => {
    if (editingId) setCoachDismissed(true);
  }, [editingId]);

  // Report the selection count up (the inspector switches to bulk mode when >1).
  const onSelectionCountRef = useLatestRef(onSelectionCount);
  useEffect(() => {
    onSelectionCountRef.current?.(selectedIds.size);
  }, [selectedIds]);

  // Report a per-field "mixed" summary of the selection, so the inspector can blank-out + label a
  // task field the selected topics disagree on (instead of showing the anchor's value). Keyed on the
  // live doc too, so a bulk edit re-fires and collapses "Mixed" → the just-applied uniform value.
  const onSelectionFieldsRef = useLatestRef(onSelectionFields);
  useEffect(() => {
    onSelectionFieldsRef.current?.(selectionFields(renderDoc, selectedIds));
  }, [selectedIds, renderDoc]);

  // Markers/tags-on-all-vs-some summary for tri-state bulk chips. Keyed on the live doc too, so a
  // bulk toggle re-fires and a value flips between "all" and "some" as topics gain/lose it.
  const onSelectionMarkerTagsRef = useLatestRef(onSelectionMarkerTags);
  useEffect(() => {
    onSelectionMarkerTagsRef.current?.({
      markers: selectionMarkers(renderDoc, selectedIds),
      tags: selectionTags(renderDoc, selectedIds),
    });
  }, [selectedIds, renderDoc]);

  // Re-layout on a live layout-kind change (initial mount is already laid out).
  const firstRun = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `direction` is the trigger; sync reads directionRef.
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    sync(docRef.current);
    const raf = requestAnimationFrame(() =>
      fitView({ duration: reducedMotionRef.current ? 0 : motion.dur.fit, maxZoom: FIT_MAX_ZOOM }),
    );
    return () => cancelAnimationFrame(raf);
  }, [direction, sync, fitView]);

  // Re-project + re-layout when auto-numbering is toggled (number prefixes change node widths).
  const firstNumberRun = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `numbered` is the trigger; sync reads numberedRef.
  useEffect(() => {
    if (firstNumberRun.current) {
      firstNumberRun.current = false;
      return;
    }
    measuredCacheRef.current.clear();
    sync(docRef.current);
  }, [numbered, sync]);

  // Apply the read-only Power Filter by toggling node/edge opacity in place — no re-layout, since
  // dimming doesn't change sizes. Lit = matches + their ancestors (computed in App); null = off.
  // The "hide" mode instead removes non-lit nodes/edges (React Flow `hidden`); that interacts with the
  // brace-map's own hidden ribbons, so it can't be done in place — a full rebuild gets it right. We
  // also rebuild on the frame hide turns OFF (wasHideRef) so stale `hidden` flags clear cleanly.
  const wasHideRef = useRef(false);
  useEffect(() => {
    if (hideUnmatched || wasHideRef.current) {
      wasHideRef.current = hideUnmatched;
      sync(docRef.current);
      return;
    }
    setNodes((ns) =>
      ns.map((n) => {
        const dimmed = litIds ? !litIds.has(n.id) : false;
        const matched = highlightIds ? highlightIds.has(n.id) : false;
        return Boolean(n.data.dimmed) === dimmed && Boolean(n.data.matched) === matched
          ? n
          : { ...n, data: { ...n.data, dimmed, matched } };
      }),
    );
    setEdges((es) =>
      es.map((e) => {
        const dimmed = litIds ? !(litIds.has(e.source) && litIds.has(e.target)) : false;
        return Boolean(e.data?.dimmed) === dimmed
          ? e
          : { ...e, data: { ...(e.data as EdgeData), dimmed } };
      }),
    );
  }, [litIds, highlightIds, hideUnmatched, sync, setNodes, setEdges]);

  // Reflect the live drag-to-reparent target as a node-data flag so TopicNode rings it (#11). Only
  // the target's `data` changes (the equality guard skips the rest); cleared when the drag ends.
  useEffect(() => {
    setNodes((ns) =>
      ns.map((n) => {
        const isTarget = n.id === dropTargetId;
        return Boolean(n.data.dropTarget) === isTarget
          ? n
          : { ...n, data: { ...n.data, dropTarget: isTarget } };
      }),
    );
  }, [dropTargetId, setNodes]);

  // One-time refine once React Flow has measured the nodes (better sizing than estimates).
  const refined = useRef(false);
  useEffect(() => {
    if (!initialized || refined.current) return;
    refined.current = true;
    sync(docRef.current);
  }, [initialized, sync]);

  // Delete a node and its branch immediately — no blocking "Are you sure?" modal (#9). The delete is
  // a normal undoable edit, and App turns the onDelete report into a "… deleted — Undo" toast wired
  // to undo(), so it's always reversible. Shared by the keyboard Delete, the context menu, and the
  // on-node popover. A no-op (deleting the root / a missing node) reports nothing.
  const deleteNodeWithUndo = useCallback(
    (id: string) => {
      const node = findNodeOrCalloutAsMapNode(docRef.current, id);
      const r = removeAny(docRef.current, id);
      if (r.doc === docRef.current) {
        // No-op: the central topic can't be deleted. Tell the user why nothing happened (a missing
        // node — already gone — is silent; only the root case reaches here with a live node).
        if (node && id === docRef.current.root.id)
          onHintRef.current?.(t("canvas.hint.rootUndeletable"));
        return;
      }
      apply(r);
      onDeleteRef.current?.(node?.topic?.trim() || "topic", node ? countDescendants(node) : 0);
    },
    [apply],
  );

  // Delete the WHOLE selection (every selected node's branch) as one undoable edit — the Delete key
  // and the inspector's Delete both route here. A single selection keeps the original per-topic
  // "… deleted — Undo" wording; a multi-select reports "N topics". Returns false if nothing's selected.
  const deleteSelectionWithUndo = useCallback((): boolean => {
    const ids = [...selectedIdsRef.current];
    const list = ids.length > 0 ? ids : selectedRef.current ? [selectedRef.current] : [];
    if (list.length === 0) return false;
    if (list.length === 1) {
      deleteNodeWithUndo(list[0]);
      return true;
    }
    const r = removeManyAny(docRef.current, list);
    if (r.doc === docRef.current) {
      // Every selected id was the root / already gone (e.g. only the central topic was selected).
      if (list.includes(docRef.current.root.id))
        onHintRef.current?.(t("canvas.hint.rootUndeletable"));
      return true;
    }
    apply(r);
    onDeleteRef.current?.(`${r.removed} topic${r.removed === 1 ? "" : "s"}`, 0);
    return true;
  }, [apply, deleteNodeWithUndo]);

  // Keyboard tree-building (when a node is selected and we're not inline-editing or in a field). The
  // pure key→intent mapping lives in flow/keyIntent.ts; here we only wire the listener + dispatch.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Fit-to-view shortcuts: Shift+1 = fit all, Shift+2 = fit the current selection. Keyed on e.code
      // (Digit1/Digit2) so they're keyboard-layout robust — e.key would be "!"/"@" with Shift held, and
      // would otherwise fall through to type-to-edit. Skipped while inline-editing or focused in a field.
      if (
        e.shiftKey &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        (e.code === "Digit1" || e.code === "Digit2") &&
        !editingRef.current
      ) {
        const inField = isEditableElement(e.target);
        if (!inField) {
          e.preventDefault();
          if (e.code === "Digit1")
            fitView({
              duration: reducedMotionRef.current ? 0 : motion.dur.fit,
              maxZoom: FIT_MAX_ZOOM,
            });
          else {
            const ids = [...selectedIdsRef.current];
            fitView({
              duration: reducedMotionRef.current ? 0 : motion.dur.fit,
              maxZoom: 1.5,
              nodes: ids.length ? ids.map((id) => ({ id })) : undefined,
            });
          }
          return;
        }
      }
      const rawTarget = e.target as HTMLElement | null;
      const isStandby = rawTarget?.dataset?.mmImeStandby === "true";
      // Escape exits Format Painter cleanly before falling through to keyIntent.
      if (e.key === "Escape" && formatPainterModeRef.current !== "off") {
        e.preventDefault();
        updatePainterMode("off");
        return;
      }
      const intent = keyIntent(
        {
          key: e.key,
          code: e.code,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          isComposing: e.isComposing || e.key === "Process" || e.keyCode === 229,
          target: isStandby ? null : rawTarget,
        },
        {
          editing: !!editingRef.current,
          // First-run: on an empty map (bare root, nothing selected) fall back to the root, so the
          // coachmark's advertised Tab / Enter / type-to-edit keys act on it instead of no-op'ing on
          // a null selection. Doesn't touch the mount render (the fresh-map Map panel is unchanged).
          selectedId:
            selectedRef.current ??
            (docRef.current.root.children.length === 0 &&
            !(docRef.current.floatingTopics?.length ?? 0)
              ? docRef.current.root.id
              : null),
          linking: !!linkingFromRef.current,
          freeform: !!docRef.current.meta?.freeform,
          pwa: isStandalonePwa(),
        },
      );
      if (!intent) return;
      // View mode: honour only reading / navigating keys; say why an editing key did nothing.
      if (readOnlyRef.current && !isViewIntent(intent.kind)) {
        onHintRef.current?.(t("canvas.hint.viewOnly"));
        return;
      }
      // Every intent but the two clears consumes the key.
      if (intent.kind !== "clearLinking" && intent.kind !== "clearDropTarget") e.preventDefault();
      switch (intent.kind) {
        case "clearLinking":
          setLinkingFrom(null);
          break;
        case "startLinking":
          setLinkingFrom(intent.id);
          onHintRef.current?.(t("canvas.hint.linkingKeyboard"));
          break;
        case "completeLink": {
          const from = linkingFromRef.current;
          if (from && from !== intent.id) {
            // Same silent-create + inline-label flow as the mouse paths: draw the relationship,
            // then open its label editor on the line (type to label, Escape keeps it unlabelled).
            const r = addLinkAny(docRef.current, from, intent.id);
            if (r.doc !== docRef.current) {
              apply(r);
              const created = (r.doc.links ?? []).find(
                (l) => l.from === from && l.to === intent.id,
              );
              if (created) setEditingLinkId(created.id);
            }
          }
          setLinkingFrom(null);
          break;
        }
        case "nudge": {
          // Keyboard reposition in freeform (WCAG 2.5.7). Base off the node's stored pos, or its live
          // on-screen position if it's never been dragged; locked nodes don't move.
          const n = findAnyNode(docRef.current, intent.id);
          if (n && !n.locked) {
            const live = getNodes().find((m) => m.id === intent.id);
            const base =
              n.pos ?? (live ? { x: live.position.x, y: live.position.y } : { x: 0, y: 0 });
            const STEP = 10;
            const dx = intent.dir === "left" ? -STEP : intent.dir === "right" ? STEP : 0;
            const dy = intent.dir === "up" ? -STEP : intent.dir === "down" ? STEP : 0;
            apply(setNodePos(docRef.current, intent.id, base.x + dx, base.y + dy));
          }
          break;
        }
        case "setPriority":
          apply(setPriorityAny(docRef.current, intent.id, intent.level));
          break;
        case "zoomIn":
          void zoomIn({ duration: reducedMotionRef.current ? 0 : motion.dur.viewport });
          break;
        case "zoomOut":
          void zoomOut({ duration: reducedMotionRef.current ? 0 : motion.dur.viewport });
          break;
        case "zoomReset":
          void zoomTo(1, { duration: reducedMotionRef.current ? 0 : motion.dur.viewport });
          break;
        case "clearDropTarget":
          setDragGhost(null);
          setDropTargetId(null); // clear a stray drag-reparent indicator
          setDropPreview(null);
          break;
        case "undo":
          undoAction();
          break;
        case "redo":
          redoAction();
          break;
        case "addChild": {
          const d = docRef.current;
          const label = intent.id === d.root.id ? t("canvas.topic.main") : t("canvas.topic.sub");
          apply(addChildAny(d, intent.id, label), false);
          break;
        }
        case "addSibling": {
          const d = docRef.current;
          const isMain = intent.id === d.root.id || findParent(d, intent.id)?.id === d.root.id;
          apply(
            addSiblingAny(
              d,
              intent.id,
              isMain ? t("canvas.topic.main") : t("canvas.topic.sub"),
              false,
            ),
            false,
          );
          break;
        }
        case "addSiblingBefore": {
          const d = docRef.current;
          const isMain = intent.id === d.root.id || findParent(d, intent.id)?.id === d.root.id;
          apply(
            addSiblingAny(
              d,
              intent.id,
              isMain ? t("canvas.topic.main") : t("canvas.topic.sub"),
              true,
            ),
            false,
          );
          break;
        }
        case "tabNav": {
          const next = nextTabSelectionId(docRef.current, intent.id, intent.backward);
          if (next) selectNodeById(next);
          break;
        }
        // Indent / outdent apply to the WHOLE selection (one undo step) when several are selected —
        // not just the anchor — so multi-select restructuring matches multi-select Delete.
        case "outdent": {
          const ids = selectedIdsRef.current;
          if (ids.size > 1) apply(applyAcrossIds(docRef.current, ids, outdent));
          else apply(outdentAny(docRef.current, intent.id));
          break;
        }
        case "indent": {
          const ids = selectedIdsRef.current;
          if (ids.size > 1) apply(applyAcrossIds(docRef.current, ids, indent));
          else apply(indentAny(docRef.current, intent.id));
          break;
        }
        case "moveUp":
          apply(moveSiblingAny(docRef.current, intent.id, "up"));
          break;
        case "moveDown":
          apply(moveSiblingAny(docRef.current, intent.id, "down"));
          break;
        case "delete":
          deleteSelectionWithUndo();
          break;
        case "navBack": {
          // Backspace: return to the previous surviving focused topic (MM-BEH-002 Q4-4).
          const hist = focusHistoryRef.current;
          const cur = selectedRef.current;
          const visible = new Set(getNodes().map((n) => n.id));
          while (hist.length > 0 && hist[hist.length - 1] === cur) hist.pop();
          while (hist.length > 0) {
            const candidate = hist[hist.length - 1];
            if (candidate !== cur && visible.has(candidate)) {
              navigatingBackRef.current = true;
              selectNodeById(candidate);
              break;
            }
            hist.pop();
          }
          break;
        }
        case "openNote":
          editingApi.openNote(intent.id);
          break;
        case "rename":
          startEdit(intent.id);
          break;
        case "typeEdit":
          startEdit(intent.id, intent.seed);
          break;
        case "selectDir": {
          const kind = docRef.current.meta?.freeform ? "freeform" : directionRef.current;
          const nav = arrowNavigate(docRef.current, intent.id, intent.dir, kind);
          if (!nav) break;
          if (nav.expandId) {
            const r = toggleCollapse(docRef.current, nav.expandId);
            if (r.doc !== docRef.current) apply({ doc: r.doc, selectId: nav.targetId });
          } else {
            selectNodeById(nav.targetId);
          }
          break;
        }
        case "cutBranch": {
          const calloutHit = locateInCallouts(docRef.current, intent.id);
          if (selectedIdsRef.current.size <= 1 && calloutHit?.kind === "callout") {
            setCopiedCallout(calloutHit.callout);
            apply(removeInCallout(docRef.current, intent.id));
            onHintRef.current?.(t("canvas.hint.calloutCut"));
            break;
          }
          // Multi-select cuts every maximal selected branch (never the central root); a single
          // selection cuts just the anchor — copying to the branch clipboard + deleting in one undo step.
          const sel = selectedIdsRef.current;
          const rawIds =
            sel.size > 1
              ? [
                  ...maximalBranchIds(
                    docRef.current,
                    [...sel].filter((id) => !isInsideCallout(docRef.current, id)),
                  ),
                  ...[...sel].filter((id) => isInsideCallout(docRef.current, id)),
                ]
              : [intent.id];
          const ids = rawIds.filter((id) => id !== docRef.current.root.id);
          if (ids.length === 0) {
            onHintRef.current?.(t("canvas.hint.cannotCutRoot"));
            break;
          }
          const nodes = ids
            .map((id) => findNodeOrCalloutAsMapNode(docRef.current, id))
            .filter((n): n is MapNode => Boolean(n))
            .map((n) => structuredClone(n));
          if (nodes.length === 0) break;
          invalidateCalloutPaste();
          setBranches(nodes);
          const r =
            ids.length > 1 ? removeManyAny(docRef.current, ids) : removeAny(docRef.current, ids[0]);
          if (r.doc !== docRef.current) apply(r);
          onHintRef.current?.(t("canvas.hint.branchCut", { n: nodes.length }));
          break;
        }
        case "copyBranch": {
          const calloutHit = locateInCallouts(docRef.current, intent.id);
          if (selectedIdsRef.current.size <= 1 && calloutHit?.kind === "callout") {
            setCopiedCallout(calloutHit.callout);
            onHintRef.current?.(t("canvas.hint.calloutCopied"));
            break;
          }
          // Multi-select copies every selected branch (minus any nested inside another); a single
          // selection copies just the anchor. Both land in the cross-map clipboard for paste.
          const sel = selectedIdsRef.current;
          const ids =
            sel.size > 1
              ? [
                  ...maximalBranchIds(
                    docRef.current,
                    [...sel].filter((id) => !isInsideCallout(docRef.current, id)),
                  ),
                  ...[...sel].filter((id) => isInsideCallout(docRef.current, id)),
                ]
              : [intent.id];
          const nodes = ids
            .map((id) => findNodeOrCalloutAsMapNode(docRef.current, id))
            .filter((n): n is MapNode => Boolean(n))
            .map((n) => structuredClone(n));
          if (nodes.length === 0) break;
          invalidateCalloutPaste();
          setBranches(nodes);
          // One plural message, not a hand-written `=== 1` ternary: English needs two forms here but
          // Slavic languages need four, and `Intl.PluralRules` picks the arm from `n`.
          onHintRef.current?.(t("canvas.hint.branchCopied", { n: nodes.length }));
          break;
        }
        case "duplicateBranch": {
          if (isInsideCallout(docRef.current, intent.id)) {
            apply(duplicateInCallout(docRef.current, intent.id));
            onHintRef.current?.(t("canvas.hint.branchDuplicated"));
            break;
          }
          const n = findAnyNode(docRef.current, intent.id);
          if (!n || intent.id === docRef.current.root.id) {
            onHintRef.current?.(t("canvas.hint.selectToDuplicate"));
            break;
          }
          // Paste a clone under the same parent → a sibling (or floating if the node has no parent).
          const parent = findParent(docRef.current, intent.id);
          apply(pasteBranch(docRef.current, parent?.id ?? null, structuredClone(n)));
          onHintRef.current?.(t("canvas.hint.branchDuplicated"));
          break;
        }
        case "pasteAlternate": {
          // MindManager Ctrl/⌘+Shift+V: paste as the OPPOSITE kind —
          //   copied branch → Paste as callout; copied callout → Paste as normal child topic.
          const clips = getBranches();
          const calloutClip = getCopiedCallout();
          const preferCallout =
            Boolean(calloutClip) && (isCalloutClipboardFresh() || clips.length === 0);
          if (preferCallout && calloutClip) {
            apply(addSubtreeAny(docRef.current, intent.id, [calloutToMapNodeFresh(calloutClip)]));
            onHintRef.current?.(t("canvas.hint.branchPasted", { n: 1 }));
          } else if (clips.length > 0) {
            apply(pasteNodesAsCallouts(docRef.current, intent.id, clips));
            onHintRef.current?.(t("canvas.hint.calloutPasted"));
          } else {
            onHintRef.current?.(t("canvas.hint.nothingToPaste"));
          }
          break;
        }
        case "pasteNextSibling": {
          // MindManager Ctrl/⌘+Alt+V: paste as next sibling directly below the selected topic.
          const clips = getBranches();
          const calloutClip = getCopiedCallout();
          const preferCallout =
            Boolean(calloutClip) && (isCalloutClipboardFresh() || clips.length === 0);
          if (preferCallout && calloutClip) {
            apply(pasteCalloutAsNextSibling(docRef.current, intent.id, calloutClip));
            onHintRef.current?.(
              locateInCallouts(docRef.current, intent.id)?.kind === "callout"
                ? t("canvas.hint.calloutPasted")
                : t("canvas.hint.branchPasted", { n: 1 }),
            );
          } else if (clips.length > 0) {
            apply(pasteSubtreeAsNextSibling(docRef.current, intent.id, clips));
            onHintRef.current?.(t("canvas.hint.branchPasted", { n: clips.length }));
          } else {
            onHintRef.current?.(t("canvas.hint.nothingToPaste"));
          }
          break;
        }
        case "expandLevel":
          apply(expandBranchToLevel(docRef.current, intent.id, intent.levels));
          break;
        case "collapseBranch":
          apply(collapseBranchDeep(docRef.current, intent.id));
          break;
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [
    apply,
    updatePainterMode,
    undoAction,
    redoAction,
    deleteSelectionWithUndo,
    startEdit,
    selectNodeById,
    editingApi,
    fitView,
    getNodes,
    zoomIn,
    zoomOut,
    zoomTo,
  ]);

  // (The context menu's own outside-pointerdown + Escape close lives in the ContextMenu primitive.)

  // Space-bar pan (A1): hold Space → "pan from anywhere" (see the spacePan state). Guarded against the
  // inline topic editor / any text field so a typed space still types; preventDefault on keydown stops
  // the page from scrolling. A window blur resets the flag so the mode can't get stuck held.
  useEffect(() => {
    const inField = () => !!editingRef.current || isEditableElement(document.activeElement);
    const onDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      if (e.repeat || inField()) return;
      e.preventDefault();
      setSpacePan(true);
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.key === " ") setSpacePan(false);
    };
    const reset = () => setSpacePan(false);
    document.addEventListener("keydown", onDown);
    document.addEventListener("keyup", onUp);
    window.addEventListener("blur", reset);
    return () => {
      document.removeEventListener("keydown", onDown);
      document.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", reset);
    };
  }, []);

  const withSelected = useCallback((fn: (id: string) => void): boolean => {
    const id = selectedRef.current;
    if (!id) return false;
    fn(id);
    return true;
  }, []);

  // Leading+trailing rAF coalescer for continuous drag controls (color pickers, range sliders,
  // zoom slider). First event runs synchronously (zero click/test latency); burst events arriving
  // before the next painted frame replace the pending callback so at most ONE heavy layout/sync
  // executes per animation frame — eliminating lag spirals on large maps.
  const rafDragRef = useRef<Map<string, { id: number; pending: (() => void) | null }>>(new Map());
  useEffect(
    () => () => {
      for (const slot of rafDragRef.current.values()) cancelAnimationFrame(slot.id);
      rafDragRef.current.clear();
    },
    [],
  );
  const runCoalesced = useCallback((key: string, fn: () => void, immediate = false) => {
    const map = rafDragRef.current;
    if (immediate) {
      const existing = map.get(key);
      if (existing) {
        cancelAnimationFrame(existing.id);
        map.delete(key);
      }
      fn();
      return;
    }
    const existing = map.get(key);
    if (existing) {
      existing.pending = fn;
      return;
    }
    fn();
    const arm = (): number =>
      requestAnimationFrame(() => {
        const slot = map.get(key);
        if (!slot) return;
        if (slot.pending) {
          const next = slot.pending;
          slot.pending = null;
          next();
          slot.id = arm();
        } else {
          map.delete(key);
        }
      });
    map.set(key, { id: arm(), pending: null });
  }, []);

  // Fold a pure op over every selected node and commit the result as ONE undo step. Used by the
  // value-setting bulk edits (style / progress / dates / priority) — for a single selection this is
  // identical to the old single-node path (the set is {anchor}). Per-item edits (note / image /
  // hyperlink / attachments / tags / markers) stay on `withSelected` (the anchor only).
  const withSelectedAll = useCallback(
    (op: (doc: MindMapDoc, id: string) => OpResult, coalesceKey?: string): boolean => {
      const ids = [...selectedIdsRef.current];
      if (ids.length === 0) return false;
      let doc = docRef.current;
      for (const id of ids) doc = op(doc, id).doc;
      if (doc !== docRef.current) apply({ doc }, false, false, coalesceKey);
      return true;
    },
    [apply],
  );

  // Measured on-canvas node sizes (id → w/h), for align/distribute (centre + right/bottom need widths).
  const measuredSizes = useCallback((): NodeSizes => {
    const out: NodeSizes = {};
    for (const n of getNodes())
      out[n.id] = { w: n.measured?.width ?? 0, h: n.measured?.height ?? 0 };
    return out;
  }, [getNodes]);

  // Apply a pure cross-link op to the selected relationship edge (the edge-inspector path); false if
  // no edge is selected. Mirrors withSelected for nodes.
  const withSelectedLink = useCallback(
    (op: (doc: MindMapDoc, id: string) => OpResult, coalesceKey?: string): boolean => {
      const id = selectedEdgeIdRef.current;
      if (!id) return false;
      apply(op(docRef.current, id), false, false, coalesceKey);
      // Re-resolve the selected edge from the UPDATED doc so the inspector's controls (direction /
      // width / dash / curve highlights) reflect the edit live — the SelectedEdge handed to the app
      // is otherwise captured at selection time and would show stale state after a preset / control.
      // For deleteLink the id no longer resolves → null, which simply clears the inspector.
      fireSelectEdge(id);
      return true;
    },
    [apply, fireSelectEdge],
  );

  // Apply a pure op to the selected overlay (the op picks the right transform by kind); false if none.
  const withSelectedOverlay = useCallback(
    (op: (sel: SelectedOverlay) => OpResult, coalesceKey?: string): boolean => {
      const sel = selectedOverlayRef.current;
      if (!sel) return false;
      apply(op(sel), false, false, coalesceKey);
      return true;
    },
    [apply],
  );

  // Delete the selected overlay (boundary / summary / callout). Shared by the imperative handle and the
  // keyboard listener below — pressing Delete with an overlay selected used to be a silent no-op.
  const deleteSelectedOverlay = useCallback((): boolean => {
    const ok = withSelectedOverlay((sel) => OVERLAY_OPS[sel.kind].del(docRef.current, sel));
    if (ok) clearOverlaySelection();
    return ok;
  }, [withSelectedOverlay, clearOverlaySelection]);

  // Select an overlay (clears node + edge first — mutually exclusive), then resolve + fire.
  const selectOverlay = useCallback(
    (sel: { kind: SelectedOverlay["kind"]; id: string; nodeId?: string }) => {
      setMenu(null);
      setLinkingFrom(null);
      selectOnly(null);
      fireSelect(null);
      clearEdgeSelection();
      fireSelectOverlay(sel);
    },
    [selectOnly, fireSelect, clearEdgeSelection, fireSelectOverlay],
  );
  // Right-click an overlay → select it (so the mutators target it) + open its context menu.
  const openOverlayMenu = useCallback(
    (
      e: React.MouseEvent,
      overlay: { kind: SelectedOverlay["kind"]; id: string; nodeId?: string },
    ) => {
      e.preventDefault();
      e.stopPropagation();
      selectOverlay(overlay);
      setOverlayMenu({ x: e.clientX, y: e.clientY, overlay });
    },
    [selectOverlay],
  );
  const handleSelectBoundary = useCallback(
    (id: string) => selectOverlay({ kind: "boundary", id }),
    [selectOverlay],
  );
  const handleSelectSummaryOverlay = useCallback(
    (id: string) => selectOverlay({ kind: "summary", id }),
    [selectOverlay],
  );
  const handleAddCallout = useCallback(
    (id: string) => {
      const r = addCalloutToTarget(docRef.current, id);
      if (r.doc !== docRef.current) apply(r, true);
    },
    [apply],
  );
  const handleCopyCallout = useCallback((_nodeId: string, calloutId: string): boolean => {
    const hit = locateInCallouts(docRef.current, calloutId);
    if (!hit || hit.kind !== "callout") return false;
    setCopiedCallout(hit.callout);
    onHintRef.current?.(t("canvas.hint.calloutCopied"));
    return true;
  }, []);
  const handleCutCallout = useCallback(
    (_nodeId: string, calloutId: string): boolean => {
      if (readOnlyRef.current) return false;
      const hit = locateInCallouts(docRef.current, calloutId);
      if (!hit || hit.kind !== "callout") return false;
      setCopiedCallout(hit.callout);
      apply(removeInCallout(docRef.current, calloutId));
      clearOverlaySelection();
      onHintRef.current?.(t("canvas.hint.calloutCut"));
      return true;
    },
    [apply, clearOverlaySelection],
  );
  const handlePasteCallout = useCallback(
    (targetNodeId: string): boolean => {
      if (readOnlyRef.current) return false;
      const clip = getCopiedCallout();
      if (!clip) return false;
      const r = pasteCalloutToTarget(docRef.current, targetNodeId, clip);
      if (r.doc === docRef.current) return false;
      apply(r);
      onHintRef.current?.(t("canvas.hint.calloutPasted"));
      return true;
    },
    [apply],
  );

  // Keyboard Delete for boundary/summary overlays (callouts are full TopicNodes handled by keyIntent).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const sel = selectedOverlayRef.current;
      if (!sel || editingRef.current) return;
      if (isEditableElement(e.target)) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelectedOverlay();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [deleteSelectedOverlay]);

  // Capture-phase paste for copied/cut callouts (runs before window's bubble-phase branch/text
  // paste handler so Ctrl/⌘+V pastes the callout onto the selected topic without touching the eager
  // clipboard hook). Yields to images, text editors, newer branch copies, and external text.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (readOnlyRef.current || editingRef.current) return;
      if (isEditableElement(document.activeElement)) return;
      const items = e.clipboardData?.items;
      if (items && [...items].some((i) => i.type.startsWith("image/"))) return;
      const text = e.clipboardData?.getData("text/plain") ?? "";
      if (!shouldPasteCallout(text)) return;
      const selOv = selectedOverlayRef.current;
      const targetId =
        selectedRef.current ?? (selOv?.kind === "callout" ? (selOv.nodeId ?? null) : null);
      if (!targetId) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      handlePasteCallout(targetId);
    };
    window.addEventListener("paste", onPaste, true);
    window.addEventListener("blur", markCalloutClipboardStale);
    return () => {
      window.removeEventListener("paste", onPaste, true);
      window.removeEventListener("blur", markCalloutClipboardStale);
    };
  }, [handlePasteCallout]);

  useImperativeHandle(
    ref,
    (): MindMapHandle => ({
      // Author a clean native-text SVG straight from the model + the live node rects
      // (position + measured size). Flows through useMapExports.cleanSvg() to drive
      // png/svg/html/pdf — and, unlike the old export, carries arrow + boundary labels.
      exportSvg: (rootId?: string) => {
        // Scoped ("Export this branch", B4): render a subtree doc rooted at `rootId`, keeping the live
        // node positions (subtreeExportDoc preserves ids) filtered to that subtree so the branch renders
        // exactly as on canvas, framed to its own bounds. No rootId → the whole map (unchanged).
        const exportDoc = rootId
          ? (subtreeExportDoc(docRef.current, rootId) ?? docRef.current)
          : docRef.current;
        const keep = rootId ? new Set(subtreeIds(exportDoc.root)) : null;
        const rects = new Map<string, NodeRect>();
        for (const n of getNodes()) {
          if (keep && !keep.has(n.id)) continue;
          rects.set(n.id, {
            x: n.position.x,
            y: n.position.y,
            w: n.measured?.width ?? 0,
            h: n.measured?.height ?? 0,
          });
        }
        const cssVar = (themeRef.current ?? mindManagerTheme).cssVar;
        const svg = buildFlowSvg(
          exportDoc,
          rects,
          paletteRef.current,
          cssVar,
          numberedRef.current,
          todayISO(),
          directionRef.current === "brace" ? computeBraces(exportDoc) : undefined,
          exportDoc.meta?.freeform ? "freeform" : directionRef.current,
        );
        return new Blob([svg], { type: "image/svg+xml" });
      },
      fit: () =>
        fitView({ duration: reducedMotionRef.current ? 0 : motion.dur.fit, maxZoom: FIT_MAX_ZOOM }),
      // Snapshot viewport + undo/redo stacks so the tab switcher can restore them on a remount.
      getSession: (): CanvasSession => ({ viewport: getViewport(), history: historyRef.current }),
      getViewport: () => getViewport(),
      setViewport: (vp) =>
        setViewport(vp, { duration: reducedMotionRef.current ? 0 : motion.dur.viewport }),
      focusNode: focusNodeById,
      frameBranch,
      setSelectedImage: (image) =>
        withSelected((id) => {
          measuredCacheRef.current.delete(id);
          apply(setImageAny(docRef.current, id, image));
        }),
      // Id-based variants for the drag-a-file-onto-a-topic path (the target is the dropped-on node,
      // not necessarily the selected one). Supports main tree, floating, and Callout topics.
      setNodeImage: (id, image) => {
        if (!findNodeOrCalloutAsMapNode(docRef.current, id)) return false;
        measuredCacheRef.current.delete(id);
        apply(setImageAny(docRef.current, id, image));
        return true;
      },
      addNodeAttachment: (id, attachment) => {
        if (!findNodeOrCalloutAsMapNode(docRef.current, id)) return false;
        apply(addAttachmentAny(docRef.current, id, attachment));
        return true;
      },
      setSelectedNote: (note) => withSelected((id) => apply(setNoteAny(docRef.current, id, note))),
      toggleSelectedIcon: (icon) =>
        withSelected((id) => apply(toggleIconAny(docRef.current, id, icon))),
      bulkToggleSelectedIcon: (icon) => {
        const ids = [...selectedIdsRef.current];
        if (ids.length === 0) return false;
        apply(bulkToggleIconAny(docRef.current, ids, icon));
        return true;
      },
      bulkToggleSelectedTag: (tag) => {
        const ids = [...selectedIdsRef.current];
        if (ids.length === 0) return false;
        apply(bulkToggleTagAny(docRef.current, ids, tag));
        return true;
      },
      replaceTopics: (query, replacement, scope) => {
        const res = replaceTopics(docRef.current, query, replacement, scope);
        if (res.count > 0) apply({ doc: res.doc });
        return res.count;
      },
      setAllExpanded: (expanded) => apply(setAllExpanded(docRef.current, expanded)),
      setExpandedToLevel: (level) => apply(setExpandedToLevel(docRef.current, level)),
      setNodeSide: (id, side) => apply(setNodeSide(docRef.current, id, side)),
      balanceMap: () => apply(balanceMap(docRef.current)),
      setFreeform: (on) => {
        if (on) {
          // Seed each node's pos from where it currently sits, so the switch is seamless.
          const positions = new Map<string, { x: number; y: number }>();
          for (const n of getNodes()) positions.set(n.id, { x: n.position.x, y: n.position.y });
          apply(setFreeform(docRef.current, true, positions));
        } else {
          apply(setFreeform(docRef.current, false));
        }
      },
      setBackdrop: (kind) => {
        // Add the frame and switch to free-canvas mode so topics drag into its regions (one undo).
        const positions = new Map<string, { x: number; y: number }>();
        for (const n of getNodes()) positions.set(n.id, { x: n.position.x, y: n.position.y });
        const withBackdrop = setBackdrop(docRef.current, kind).doc;
        apply({ doc: setFreeform(withBackdrop, true, positions).doc });
      },
      setBackdropRings: (delta) => apply(setBackdropRings(docRef.current, delta)),
      clearBackdrop: () => apply(clearBackdrop(docRef.current)),
      addShape: (kind) => {
        // Drop the shape at the viewport centre + switch to free-canvas mode (preserving node
        // positions), in one undo step, then select it so its inline toolbar shows.
        const pane = document.querySelector(".react-flow__pane");
        const rect = pane?.getBoundingClientRect();
        const centre = rect
          ? screenToFlowPosition({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 })
          : { x: 0, y: 0 };
        const positions = new Map<string, { x: number; y: number }>();
        for (const n of getNodes()) positions.set(n.id, { x: n.position.x, y: n.position.y });
        const res = addShape(docRef.current, kind, centre);
        apply({ doc: setFreeform(res.doc, true, positions).doc });
        if (res.selectId) selectShape(res.selectId);
      },
      setSelectedStyle: (patch) => {
        if (selectedIdsRef.current.size === 0) return false;
        const keys = Object.keys(patch);
        if (keys.length === 1) {
          const k = `style:${keys[0]}`;
          const val = (patch as Record<string, unknown>)[keys[0]];
          runCoalesced(
            k,
            () => withSelectedAll((doc, id) => mergeStyleAny(doc, id, patch), k),
            val === "" || val === undefined,
          );
          return true;
        }
        return withSelectedAll((doc, id) => mergeStyleAny(doc, id, patch));
      },
      setSelectedBranchColor: (color) => {
        if (selectedIdsRef.current.size === 0) return false;
        runCoalesced(
          "branchColor",
          () => withSelectedAll((doc, id) => setBranchColorAny(doc, id, color), "branchColor"),
          color === "",
        );
        return true;
      },
      setSelectedLineDash: (dash) => withSelectedAll((doc, id) => setLineDash(doc, id, dash)),
      setTopicSpacing: (spacing) => apply(setTopicSpacing(docRef.current, spacing)),
      copySelectedStyle: () => {
        const id = selectedRef.current;
        return id ? (findNodeOrCalloutAsMapNode(docRef.current, id)?.style ?? {}) : null;
      },
      startFormatPainter: (locked = false) => {
        if (formatPainterModeRef.current !== "off" && !locked) {
          updatePainterMode("off");
          return true;
        }
        const id = selectedRef.current;
        if (!id) return false;
        const fmt = extractNodeFormat(docRef.current, id);
        if (!fmt) return false;
        copiedFormatRef.current = fmt;
        const mode = locked ? "locked" : "once";
        updatePainterMode(mode);
        onHintRef.current?.(
          t(locked ? "canvas.hint.formatPainterLocked" : "canvas.hint.formatPainter"),
        );
        return true;
      },
      applyStyleToSameLevel: () => {
        const id = selectedRef.current;
        if (!id) return false;
        const r = applyFormatToSameLevel(docRef.current, id);
        if (r.doc !== docRef.current) {
          apply(r);
          onHintRef.current?.(t("canvas.hint.styleAppliedLevel"));
        }
        return true;
      },
      applyStyleToBranch: () => {
        const id = selectedRef.current;
        if (!id) return false;
        const r = applyFormatToBranch(docRef.current, id);
        if (r.doc !== docRef.current) {
          apply(r);
          onHintRef.current?.(t("canvas.hint.styleAppliedBranch"));
        }
        return true;
      },
      shuffleBranchColors: () => apply(assignBranchColors(docRef.current, paletteRef.current)),
      alignSelection: (mode) =>
        apply(alignNodes(docRef.current, selectedIdsRef.current, mode, measuredSizes())),
      distributeSelection: (axis) =>
        apply(distributeNodes(docRef.current, selectedIdsRef.current, axis, measuredSizes())),
      toggleLocked: (id) => apply(toggleLocked(docRef.current, id)),
      setSelectedHyperlink: (url) =>
        withSelected((id) => apply(setHyperlinkAny(docRef.current, id, url))),
      addSelectedHyperlink: (url) =>
        withSelected((id) => apply(addHyperlinkAny(docRef.current, id, url))),
      removeSelectedHyperlink: (index) =>
        withSelected((id) => apply(removeHyperlinkAny(docRef.current, id, index))),
      groupBranch: (id) => {
        apply(groupBranch(docRef.current, id));
        return Boolean(findAnyNode(docRef.current, id));
      },
      sortChildren: (id, by) => {
        const node = findAnyNode(docRef.current, id);
        if (!node) return false;
        apply(sortChildren(docRef.current, id, by));
        return true;
      },
      groupSelection: () => {
        const ids = [...selectedIdsRef.current];
        if (ids.length < 2) return false;
        apply(groupNodes(docRef.current, ids));
        return true;
      },
      groupSummary: (id) => {
        apply(groupSummary(docRef.current, id));
        return Boolean(findAnyNode(docRef.current, id));
      },
      isolateBranch: (id) => {
        const before = docRef.current;
        apply(isolateBranch(docRef.current, id));
        return docRef.current !== before;
      },
      detachBranch: (id) => {
        const before = docRef.current;
        apply(detachBranch(docRef.current, id));
        return docRef.current !== before;
      },
      renameMap: (title) => apply(setTopic(docRef.current, docRef.current.root.id, title)),
      renameNode: (id, topic) => apply(setTopic(docRef.current, id, topic)),
      indentNode: (id, dir) =>
        apply(dir === "in" ? indent(docRef.current, id) : outdent(docRef.current, id)),
      moveOutlineNode: (dragId, targetId, where) =>
        apply(moveInTree(docRef.current, dragId, targetId, where)),
      addOutlineChild: (id) => {
        const res = addChild(docRef.current, id);
        if (res.selectId) apply(res);
        return res.selectId ?? null;
      },
      addOutlineSibling: (id) => {
        const res = addSibling(docRef.current, id);
        if (res.selectId) apply(res);
        return res.selectId ?? null;
      },
      setBackground: (color) =>
        runCoalesced("mapBg", () =>
          apply(setBackground(docRef.current, color), false, false, "mapBg"),
        ),
      setAccentColor: (color) =>
        runCoalesced("mapAccent", () =>
          apply(setAccentColor(docRef.current, color), false, false, "mapAccent"),
        ),
      setBackgroundImage: (url) => apply(setBackgroundImage(docRef.current, url)),
      setLineJumps: (on) => apply(setLineJumps(docRef.current, on)),
      setSavedViews: (views) => apply({ doc: setSavedViews(docRef.current, views) }),
      setConnectorStyle: (style) => apply(setConnectorStyle(docRef.current, style)),
      setBranchGrowth: (growth) => apply(setBranchGrowth(docRef.current, growth)),
      setNumberStyle: (style) => apply(setNumberStyle(docRef.current, style)),
      setFontFamily: (family) => apply(setFontFamily(docRef.current, family)),
      setFontScale: (scale) =>
        runCoalesced("fontScale", () =>
          apply(setFontScale(docRef.current, scale), false, false, "fontScale"),
        ),
      setLegend: (on) => apply(setLegend(docRef.current, on)),
      setShowLinkTypes: (on) => {
        apply(setShowLinkTypes(docRef.current, on));
        // Re-resolve the selected edge so the EdgeInspector's "Show type labels" checkbox reflects the
        // new map-wide state live (edge.showTypes is captured at selection time otherwise).
        if (selectedEdgeIdRef.current) fireSelectEdge(selectedEdgeIdRef.current);
      },
      setRules: (rules) => apply(setRules(docRef.current, rules)),
      setSlides: (slides) => apply(setSlides(docRef.current, slides)),
      setSelectedTags: (tags) => withSelected((id) => apply(setTagsAny(docRef.current, id, tags))),
      setNodeTags: (id, tags) => {
        if (!findNodeOrCalloutAsMapNode(docRef.current, id)) return false;
        apply(setTagsAny(docRef.current, id, tags));
        return true;
      },
      setNodeMarkers: (id, icons) => {
        if (!findNodeOrCalloutAsMapNode(docRef.current, id)) return false;
        apply(setIconsAny(docRef.current, id, icons));
        return true;
      },
      setNodeDue: (id, due) => {
        if (!findNodeOrCalloutAsMapNode(docRef.current, id)) return false;
        apply(setDueAny(docRef.current, id, due));
        return true;
      },
      setNodeResources: (id, resources) => {
        if (!findNodeOrCalloutAsMapNode(docRef.current, id)) return false;
        apply(setResourcesAny(docRef.current, id, resources));
        return true;
      },
      renameTag: (from, to) => apply(renameTag(docRef.current, from, to)),
      deleteTag: (tag) => apply(deleteTag(docRef.current, tag)),
      setSelectedProgress: (progress) =>
        withSelectedAll((doc, id) => setProgressAny(doc, id, progress)),
      setSelectedDue: (due) => withSelectedAll((doc, id) => setDueAny(doc, id, due)),
      setSelectedStart: (start) => withSelectedAll((doc, id) => setStartAny(doc, id, start)),
      setSelectedDuration: (days) => withSelectedAll((doc, id) => setDurationAny(doc, id, days)),
      setSelectedResources: (resources) =>
        withSelectedAll((doc, id) => setResourcesAny(doc, id, resources)),
      setSelectedPriority: (priority) =>
        withSelectedAll((doc, id) => setPriorityAny(doc, id, priority)),
      shiftDates: (days, scope) => {
        // "map" → whole map (root scope); "branch" → the selected node's subtree (needs a selection).
        const scopeId =
          scope === "map" ? docRef.current.root.id : (selectedRef.current ?? undefined);
        if (scope === "branch" && !scopeId) return false;
        const r = shiftDatesAny(docRef.current, days, scopeId);
        if (r.doc === docRef.current) return false; // nothing dated in scope → no-op, report false
        apply(r);
        return true;
      },
      addSelectedAttachment: (attachment) =>
        withSelected((id) => apply(addAttachmentAny(docRef.current, id, attachment))),
      removeSelectedAttachment: (index) =>
        withSelected((id) => apply(removeAttachmentAny(docRef.current, id, index))),
      addSubtreeToSelected: (nodes) =>
        withSelected((id) => apply(addSubtreeAny(docRef.current, id, nodes))),
      addStickyNote: (color) => apply(addStickyNote(docRef.current, undefined, color)),
      addFloatingTopic: (text) => {
        const t = text.trim();
        if (!t) return;
        apply(addFloatingTopic(docRef.current, t), true);
      },
      setSelectedRollup: (mapId) =>
        withSelected((id) => apply(setRollup(docRef.current, id, mapId || undefined))),
      quickAdd: (text) => {
        const t = text.trim();
        if (!t) return;
        const parentId = selectedRef.current ?? docRef.current.root.id;
        // Burst capture: a pasted MULTI-line outline becomes a whole subtree (indentation/headings →
        // nesting) in one undo step. A single line is captured verbatim — parseOutline would strip a
        // leading bullet/number/heading from a lone topic (e.g. "1. Intro" → "Intro"). addSubtree re-ids.
        const parsed = t.includes("\n") ? parseOutline(t) : [];
        const nodes = parsed.length ? parsed : [{ id: "q", topic: t, children: [] }];
        // Apply without a selectId so the parent stays selected — rapid entry adds siblings.
        const res = addSubtree(docRef.current, parentId, nodes);
        apply({ doc: res.doc });
      },
      addChildToSelected: () =>
        withSelected((id) => {
          const d = docRef.current;
          apply(
            addChildAny(d, id, id === d.root.id ? t("canvas.topic.main") : t("canvas.topic.sub")),
            true,
          );
        }),
      // Start drawing a relationship FROM the selected topic (the ⌘K / command path for the keyboard
      // Ctrl/⌘+Shift+L gesture): arm linking mode, then the next click on another topic completes it
      // (with the label prompt). False if nothing is selected.
      startLinkFromSelected: () => withSelected((id) => setLinkingFrom(id)),
      deleteSelected: () => deleteSelectionWithUndo(),
      undo: undoAction,
      redo: redoAction,
      // Relationship (cross-link) edits — applied to the selected edge (false if none selected).
      setLinkLabel: (label) => withSelectedLink((doc, id) => setLinkLabel(doc, id, label)),
      setLinkArrow: (arrow) => withSelectedLink((doc, id) => setLinkArrow(doc, id, arrow)),
      setLinkStyle: (patch) => {
        if (!selectedEdgeIdRef.current) return false;
        const keys = Object.keys(patch);
        if (keys.length === 1) {
          const k = `link:${keys[0]}`;
          runCoalesced(k, () => withSelectedLink((doc, id) => setLinkStyle(doc, id, patch), k));
          return true;
        }
        return withSelectedLink((doc, id) => setLinkStyle(doc, id, patch));
      },
      deleteLink: () => {
        const ok = withSelectedLink((doc, id) => deleteLink(doc, id));
        if (ok) {
          setSelectedEdgeId(null);
          onSelectEdgeRef.current?.(null);
        }
        return ok;
      },
      // Overlay (boundary / summary / callout) edits — applied to the selected overlay by kind.
      setOverlayLabel: (label) =>
        withSelectedOverlay((sel) => OVERLAY_OPS[sel.kind].label(docRef.current, sel, label)),
      setOverlayColor: (color) => {
        const sel = selectedOverlayRef.current;
        if (!sel) return false;
        runCoalesced(
          "overlayColor",
          () => {
            const cur = selectedOverlayRef.current;
            const ok = withSelectedOverlay(
              (s) => OVERLAY_OPS[s.kind].color(docRef.current, s, color),
              "overlayColor",
            );
            if (ok && cur) fireSelectOverlay({ kind: cur.kind, id: cur.id, nodeId: cur.nodeId });
          },
          color === "",
        );
        return true;
      },
      setOverlayShape: (shape) => {
        const sel = selectedOverlayRef.current;
        if (sel?.kind !== "boundary") return false;
        const ok = withSelectedOverlay((s) => setBoundaryShape(docRef.current, s.id, shape));
        if (ok) fireSelectOverlay({ kind: sel.kind, id: sel.id, nodeId: sel.nodeId });
        return ok;
      },
      setOverlayDash: (dash) => {
        const sel = selectedOverlayRef.current;
        if (sel?.kind !== "boundary") return false;
        const ok = withSelectedOverlay((s) => setBoundaryDash(docRef.current, s.id, dash));
        if (ok) fireSelectOverlay({ kind: sel.kind, id: sel.id, nodeId: sel.nodeId });
        return ok;
      },
      deleteOverlay: () => deleteSelectedOverlay(),
      setBackdropColor: (color) =>
        runCoalesced("backdropColor", () =>
          apply(setBackdropColor(docRef.current, color), false, false, "backdropColor"),
        ),
    }),
    [
      runCoalesced,
      fitView,
      getNodes,
      getViewport,
      setViewport,
      screenToFlowPosition,
      apply,
      withSelected,
      withSelectedAll,
      withSelectedLink,
      withSelectedOverlay,
      measuredSizes,
      deleteSelectedOverlay,
      fireSelectEdge,
      fireSelectOverlay,
      focusNodeById,
      frameBranch,
      selectShape,
      deleteSelectionWithUndo,
      updatePainterMode,
      undoAction,
      redoAction,
    ],
  );

  // Terse selection narration for the canvas live region (the SVG graph is otherwise silent to AT).
  // Kept short so a marquee drag doesn't produce a chatty stream of announcements.
  const selectionAnnounce =
    selectedIds.size === 0
      ? ""
      : selectedIds.size === 1
        ? `Selected: ${findAnyNode(renderDoc, [...selectedIds][0])?.topic?.trim() || "topic"}`
        : `${selectedIds.size} topics selected`;

  // Memoised so the read-only SR overview only re-renders when the doc changes (not on every
  // selection/hover), keeping its O(nodes) list off the hot path.
  const relationshipsSr = useMemo(
    () => (
      <>
        <CanvasRelationshipsSR doc={renderDoc} />
        <CanvasOverlaysSR doc={renderDoc} />
      </>
    ),
    [renderDoc],
  );

  return (
    <EditingContext.Provider value={editingApi}>
      <LinkEditContext.Provider value={linkEditApi}>
        <section
          // Name the principal region so assistive tech can identify the canvas (otherwise the
          // ReactFlow SVG graph is an anonymous box) and the skip-link has a target (#mm-canvas).
          // A <section> with an accessible name is a navigable landmark — better than role on a div.
          id="mm-canvas"
          ref={canvasElRef}
          // `mm-space-pan` (A1): while the space bar is held, editor.css makes topics pointer-inert and
          // shows a grab/grabbing cursor so a left drag pans from anywhere, even over a topic.
          // `mm-view-only`: editor.css hides the node editing affordances in View mode.
          className={
            [spacePan ? "mm-space-pan" : "", readOnly ? "mm-view-only" : ""].join(" ").trim() ||
            undefined
          }
          tabIndex={-1}
          aria-roledescription="mind map canvas"
          aria-label={t("canvas.region.label", {
            title: renderDoc.title?.trim() || t("canvas.region.untitledMap"),
          })}
          {...paneLongPress}
          style={{
            height: "100%",
            width: "100%",
            display: "flex",
            flexDirection: "column",
            ...themeVars(theme),
            // Per-map background overrides the theme's canvas colour (reads the live mirror).
            ...(renderDoc.meta?.background ? { background: renderDoc.meta.background } : {}),
            ...(formatPainterMode !== "off" ? { cursor: "copy" } : {}),
          }}
          // Drop a link (or text) from the browser onto the canvas → a new floating topic;
          // drop OS files → import supported mind-map files, or attach onto the hovered topic.
          onDragEnter={(e) => {
            if (!e.dataTransfer.types.includes("Files")) return;
            fileDragDepthRef.current += 1;
            setFileDragOver(true);
          }}
          onDragOver={(e) => {
            if (
              e.dataTransfer.types.includes("Files") ||
              e.dataTransfer.types.includes("text/uri-list") ||
              e.dataTransfer.types.includes("text/plain")
            ) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }
          }}
          onDragLeave={() => {
            if (fileDragDepthRef.current === 0) return;
            fileDragDepthRef.current = Math.max(0, fileDragDepthRef.current - 1);
            if (fileDragDepthRef.current === 0) setFileDragOver(false);
          }}
          onDrop={(e) => {
            fileDragDepthRef.current = 0;
            setFileDragOver(false);
            const files = Array.from(e.dataTransfer.files ?? []);
            if (files.length > 0) {
              e.preventDefault();
              const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
              const id = nodeAtPoint(getNodes(), p.x, p.y);
              if (id) {
                const mapFiles = files.filter((f) => isAlwaysImportMapFileName(f.name));
                const attachFiles = files.filter((f) => !isAlwaysImportMapFileName(f.name));
                if (mapFiles.length > 0 && onImportFilesRef.current) {
                  onImportFilesRef.current(mapFiles);
                }
                if (attachFiles.length > 0) onDropFilesOnNodeRef.current?.(id, attachFiles);
              } else {
                const importable = files.filter((f) => isImportableFileName(f.name));
                if (importable.length > 0 && onImportFilesRef.current) {
                  onImportFilesRef.current(importable);
                } else {
                  onHintRef.current?.(t("canvas.hint.dropUnsupportedFile"));
                }
              }
              return;
            }
            const raw = (
              e.dataTransfer.getData("text/uri-list") ||
              e.dataTransfer.getData("text/plain") ||
              ""
            ).trim();
            const first = raw.split(/\r?\n/).find((l) => l && !l.startsWith("#")) ?? "";
            if (!first) return;
            e.preventDefault();
            let topic = first;
            let link: string | undefined;
            if (/^https?:\/\//i.test(first) && !isDangerousUrl(first)) {
              link = first;
              try {
                topic = new URL(first).hostname.replace(/^www\./, "") || first;
              } catch {
                topic = first;
              }
            }
            const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
            apply(addFloatingTopicAt(docRef.current, topic, { x: p.x - 60, y: p.y - 18 }, link));
          }}
          // Double-click the empty canvas to drop a new floating topic right at the cursor and edit
          // it straight away (MindManager double-click-anywhere workflow).
          // Node double-clicks stopPropagation (→ inline edit), so only bare-pane double-clicks reach
          // here; the target guard keeps clicks on the controls / minimap from creating stray topics.
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement)?.classList?.contains("react-flow__pane")) {
              const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
              apply(addFloatingTopicAt(docRef.current, "", { x: p.x - 60, y: p.y - 18 }), true);
            }
          }}
          // With `selectionOnDrag`, React Flow's Pane only invokes onPaneClick from pointerup, not
          // bare synthetic click events. Catch clean bare-pane clicks here (ignoring any click right
          // after a marquee drag finishes) so clearing selection works uniformly across pointer + AT.
          onClick={(e) => {
            if (
              (e.target as HTMLElement)?.classList?.contains("react-flow__pane") &&
              Date.now() - marqueeEndAtRef.current > 100
            ) {
              setLinkingFrom(null);
              if (formatPainterModeRef.current !== "off") updatePainterMode("off");
              selectOnly(null);
              fireSelect(null);
              clearEdgeSelection();
              clearOverlaySelection();
              setSelectedShapeId(null);
              setMenu(null);
            }
          }}
          onMouseDownCapture={(e) => {
            if (e.button === 2) {
              rightDragRef.current = { x: e.clientX, y: e.clientY, panned: false };
            }
          }}
          onContextMenuCapture={(e) => {
            const d = rightDragRef.current;
            rightDragRef.current = null;
            if (d && (d.panned || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4)) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
          // Right-click the bare pane → a canvas menu (add topic / paste branch / fit / reset zoom). The
          // pane-target guard means a right-click on a node still gets the node menu (onNodeContextMenu)
          // and never a stray pane menu. Right-drag pan is suppressed above in onContextMenuCapture.
          onContextMenu={(e) => {
            if ((e.target as HTMLElement)?.classList?.contains("react-flow__pane")) {
              e.preventDefault();
              setMenu(null);
              setPaneMenu({ x: e.clientX, y: e.clientY });
            }
          }}
        >
          {/* Polite live region narrating selection changes — gives screen-reader users a sense of
              "you are here" on a canvas that's otherwise an opaque SVG graph. */}
          <div className="mm-sr-only" aria-live="polite">
            {selectionAnnounce}
          </div>
          {/* Always-present, read-only SR list of the map's relationships (cross-links) — otherwise
              non-focusable SVG edges, invisible to assistive tech, listed nowhere else. (UI-5 a11y tail.) */}
          {relationshipsSr}
          <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={handleNodesChange}
              onEdgesChange={onEdgesChange}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              // While space-pan is held, nodes are made pointer-inert by the `.mm-space-pan` class on the
              // wrapper (pointer-events:none in editor.css), so a left drag falls through to the pane and
              // pans even over a topic; `nodesDraggable={!spacePan}` keeps RF's drag state in agreement. (A1)
              nodesDraggable={!spacePan && !readOnly}
              // Drag-to-relate: pulling from a topic's hover handle onto another topic draws a cross-link
              // (loose mode lets the drag end anywhere on the target node, not just its anchor handle).
              nodesConnectable
              connectionMode={ConnectionMode.Loose}
              onConnect={(c) => {
                // Drag-to-relate drops onto a target node: draw the relationship immediately (no modal)
                // and open its label for INLINE editing on the line — type to label it, Escape/click-away
                // keeps it unlabelled. MindManager's frictionless-linking behaviour.
                if (c.source && c.target && c.source !== c.target) {
                  const r = addLinkAny(docRef.current, c.source, c.target, "");
                  if (r.doc !== docRef.current) {
                    apply(r);
                    const created = (r.doc.links ?? []).find(
                      (l) => l.from === c.source && l.to === c.target,
                    );
                    if (created) setEditingLinkId(created.id);
                  }
                }
              }}
              deleteKeyCode={null}
              // Keyboard is owned end-to-end by the app's custom keymap (keyIntent.ts on a document
              // listener): Tab=add-child, Enter=add-sibling, arrows=move selection, F2=rename, Delete,
              // reorder, undo/redo. React Flow's built-in node-keyboard a11y (Tab-to-node + arrow-move)
              // would otherwise fire alongside it and double-handle those keys — so disable RF's model
              // outright and make our keymap the single source of truth. The accessible tree lives in the
              // Outline panel (role="tree"); canvas nodes carry names/roles but aren't RF tab stops. (UI-5)
              disableKeyboardA11y
              nodesFocusable={false}
              edgesFocusable={false}
              zoomOnDoubleClick={false}
              colorMode={(theme ?? mindManagerTheme).type}
              proOptions={{ hideAttribution: true }}
              minZoom={0.2}
              maxZoom={3}
              // Big-map virtualisation: above a node-count threshold, let React Flow cull off-screen
              // nodes/edges from the DOM so pan/zoom/edit stays fluid (nodes carry measured sizes, which
              // RF needs to compute visibility). Off on smaller maps to avoid pop-in + per-frame overhead.
              onlyRenderVisibleElements={shouldVirtualize(nodes.length)}
              // Restore a saved viewport (lossless tab switch) when present; else fit to view on mount.
              // Read from the mount-captured session so a later re-render (after App clears the one-shot
              // cache) can't flip fitView back on and re-fit away the restored viewport.
              fitView={!mountSession.current?.viewport}
              fitViewOptions={FIT_VIEW_OPTIONS}
              defaultViewport={mountSession.current?.viewport}
              // MindManager-aligned canvas navigation & selection (MM-BEH-002 D-1..D-3):
              // Left-drag on empty canvas rubber-bands a partial-intersection marquee selection;
              // Right-drag (or middle-drag, or Space+left-drag) pans the canvas. Scroll zooms.
              panOnDrag={spacePan ? true : [1, 2]}
              onMove={() => {
                if (rightDragRef.current) rightDragRef.current.panned = true;
              }}
              selectionOnDrag={!spacePan}
              selectionMode={SelectionMode.Partial}
              onSelectionStart={() => {
                marqueeActiveRef.current = true;
                pendingMarqueeRef.current = null;
              }}
              onSelectionEnd={() => {
                marqueeActiveRef.current = false;
                marqueeEndAtRef.current = Date.now();
                // React Flow sets nodesSelectionActive=true right after onSelectionEnd; clear it
                // immediately so the dashed bounding box disappears on mouse-up (MindManager feel).
                queueMicrotask(() => rfStore.setState({ nodesSelectionActive: false }));
                const pending = pendingMarqueeRef.current;
                pendingMarqueeRef.current = null;
                if (pending !== null) commitSelectionNodes(pending);
              }}
              multiSelectionKeyCode={["Shift", "Meta", "Control"]}
              onSelectionChange={onSelectionChange}
              onNodeClick={(ev, node) => {
                // Format Painter mode: clicking any topic paints the copied format in one Undo step.
                if (formatPainterModeRef.current !== "off" && copiedFormatRef.current) {
                  const r = applyCopiedFormat(docRef.current, [node.id], copiedFormatRef.current);
                  if (r.doc !== docRef.current) apply(r);
                  selectOnly(node.id);
                  fireSelect(node.id);
                  if (formatPainterModeRef.current === "once") updatePainterMode("off");
                  return;
                }
                // In "Link to…" mode, the next click on a *different* node completes the relationship —
                // silently (no modal), then opens the new line's label for inline editing.
                if (linkingFrom && node.id !== linkingFrom) {
                  const from = linkingFrom;
                  setLinkingFrom(null);
                  const r = addLinkAny(docRef.current, from, node.id, "");
                  if (r.doc !== docRef.current) {
                    apply(r);
                    const created = (r.doc.links ?? []).find(
                      (l) => l.from === from && l.to === node.id,
                    );
                    if (created) setEditingLinkId(created.id);
                  }
                  return;
                }
                setLinkingFrom(null);
                setMenu(null);
                clearEdgeSelection();
                clearOverlaySelection();
                // Shift+Click selects a contiguous sibling range from the anchor (MM-BEH-002 D-2).
                if (ev.shiftKey && !ev.metaKey && !ev.ctrlKey) {
                  const anchor = selectedRef.current;
                  if (anchor) {
                    const kind = docRef.current.meta?.freeform ? "freeform" : directionRef.current;
                    const range = siblingRangeIds(docRef.current, anchor, node.id, kind);
                    if (range && range.length > 0) {
                      const nextSet = new Set(range);
                      setSelectedIds(nextSet);
                      setNodes((nds) =>
                        nds.map((n) =>
                          n.selected === nextSet.has(n.id)
                            ? n
                            : { ...n, selected: nextSet.has(n.id) },
                        ),
                      );
                      return;
                    }
                  }
                  return;
                }
                // Ctrl/Cmd-click toggles a single node — React Flow updates selection and we mirror it.
                if (ev.metaKey || ev.ctrlKey) return;
                selectOnly(node.id);
                fireSelect(node.id);
              }}
              onEdgeClick={(_, edge) => {
                // Selecting a relationship opens the EdgeInspector; clear node + overlay (mutually
                // exclusive), and the menu / link-draw gesture.
                if (edge.type !== "crosslink") return;
                setMenu(null);
                setLinkingFrom(null);
                selectOnly(null);
                fireSelect(null);
                clearOverlaySelection();
                setSelectedShapeId(null);
                setSelectedEdgeId(edge.id);
                fireSelectEdge(edge.id);
              }}
              onEdgeDoubleClick={(_, edge) => {
                // Inline-edit a relationship's label right on the canvas (double-click the line).
                if (edge.type === "crosslink") setEditingLinkId(edge.id);
              }}
              onPaneClick={() => {
                setLinkingFrom(null);
                selectOnly(null);
                fireSelect(null);
                clearEdgeSelection();
                clearOverlaySelection();
                setSelectedShapeId(null);
                setMenu(null);
              }}
              onNodeContextMenu={(e, node) => {
                e.preventDefault();
                clearEdgeSelection();
                clearOverlaySelection();
                setSelectedShapeId(null);
                // Keep an existing multi-selection when right-clicking one of its members — so the menu
                // can offer bulk actions instead of collapsing to a single node (the natural mouse path
                // for batch work). Otherwise select just this node.
                const sel = selectedIdsRef.current;
                if (!(sel.size > 1 && sel.has(node.id))) {
                  selectOnly(node.id);
                  fireSelect(node.id);
                }
                setMenu({ x: e.clientX, y: e.clientY, id: node.id });
              }}
              onNodeDrag={(_, node) => handleDrag(node.id, node.position)}
              onNodeDragStop={(e, node) =>
                handleDragStop(node.id, node.position, {
                  shift: e.shiftKey,
                  ctrl: e.ctrlKey || e.metaKey,
                })
              }
              onSelectionDrag={(_, ns) => {
                if (ns[0]) handleDrag(ns[0].id, ns[0].position);
              }}
              onSelectionDragStop={(e, ns) => {
                if (ns[0]) {
                  handleDragStop(ns[0].id, ns[0].position, {
                    shift: e.shiftKey,
                    ctrl: e.ctrlKey || e.metaKey,
                  });
                }
              }}
              onEdgeContextMenu={(e, edge) => {
                e.preventDefault();
                if (edge.type !== "crosslink") return;
                // Select the edge (so the EdgeInspector reflects it, mirroring onEdgeClick) and open
                // the relationship context menu — no more jump-straight-to-delete confirm.
                setMenu(null);
                setLinkingFrom(null);
                selectOnly(null);
                fireSelect(null);
                clearOverlaySelection();
                setSelectedShapeId(null);
                setSelectedEdgeId(edge.id);
                fireSelectEdge(edge.id);
                setEdgeMenu({ x: e.clientX, y: e.clientY, id: edge.id });
              }}
            >
              <BackgroundImage url={renderDoc.meta?.backgroundImage} />
              <DiagramBackdrop backdrop={renderDoc.backdrop} />
              <ShapeLayer
                shapes={renderDoc.shapes ?? EMPTY_SHAPES}
                selectedId={selectedShapeId}
                onSelect={selectShape}
                onMove={(id, x, y) => {
                  // A container carries the topics inside it; a plain shape just moves. One undo step.
                  const rects = getNodes().map((n) => ({
                    id: n.id,
                    x: n.position.x,
                    y: n.position.y,
                    w: n.measured?.width ?? 0,
                    h: n.measured?.height ?? 0,
                  }));
                  apply(moveShapeAndCapture(docRef.current, id, x, y, rects));
                }}
                onResize={(id, x, y, w, h) => apply(setShapeRect(docRef.current, id, x, y, w, h))}
                onColor={(id, c) => apply(setShapeColor(docRef.current, id, c))}
                onKind={(id, k) => apply(setShapeKind(docRef.current, id, k))}
                onDelete={(id) => {
                  apply(deleteShape(docRef.current, id));
                  setSelectedShapeId(null);
                }}
              />
              <BraceConnectors braces={braces} />
              <Boundaries
                boundaries={boundaries}
                selectedId={selectedOverlay?.kind === "boundary" ? selectedOverlay.id : null}
                editingId={editingBoundaryId}
                onSelect={handleSelectBoundary}
                onStartEdit={(id) => {
                  if (!readOnlyRef.current) setEditingBoundaryId(id);
                }}
                onCommitLabel={handleCommitBoundaryLabel}
                onCancelEdit={() => setEditingBoundaryId(null)}
                onContextMenu={(e, id) => openOverlayMenu(e, { kind: "boundary", id })}
                accent={renderDoc.meta?.accentColor}
              />
              <Summaries
                summaries={summaries}
                onCommitLabel={handleCommitSummaryLabel}
                selectedId={selectedOverlay?.kind === "summary" ? selectedOverlay.id : null}
                editingId={editingSummaryId}
                onSelect={handleSelectSummaryOverlay}
                onStartEdit={(id) => {
                  if (!readOnlyRef.current) setEditingSummaryId(id);
                }}
                onCancelEdit={() => setEditingSummaryId(null)}
                onContextMenu={(e, id) => openOverlayMenu(e, { kind: "summary", id })}
              />
              <CoachMark show={showCoach} rootId={renderDoc.root.id} touch={isMobile} />
              <DropPreview preview={dropPreview} nodes={nodes} />
              <DragGhost ghost={dragGhost} />
              {renderDoc.meta?.legend ? <LegendPanel doc={renderDoc} /> : null}
              {guides.length > 0 ? (
                <ViewportPortal>
                  {guides.map((g, i) => (
                    <div
                      key={`${g.axis}:${g.pos}:${i}`}
                      style={{
                        position: "absolute",
                        background: "#f5a623",
                        pointerEvents: "none",
                        ...(g.axis === "x"
                          ? { left: g.pos, top: g.start, width: 1, height: g.end - g.start }
                          : { left: g.start, top: g.pos, height: 1, width: g.end - g.start }),
                      }}
                    />
                  ))}
                </ViewportPortal>
              ) : null}
              <AffordanceScale />
              <MinimapPanel open={minimapOpen} />
            </ReactFlow>
            {edgeMenu && !readOnly ? (
              <ContextMenu
                x={edgeMenu.x}
                y={edgeMenu.y}
                onClose={() => setEdgeMenu(null)}
                menuAriaLabel={t("canvas.menu.relationshipActions")}
                sheet={isMobile}
              >
                {(() => {
                  const id = edgeMenu.id;
                  const link = (docRef.current.links ?? []).find((l) => l.id === id);
                  const patch = (p: Parameters<typeof setLinkStyle>[2]) =>
                    apply(setLinkStyle(docRef.current, id, p));
                  return (
                    <>
                      <MenuItem
                        label={t("canvas.link.editLabel")}
                        onSelect={() => {
                          setEditingLinkId(id);
                          setEdgeMenu(null);
                        }}
                      />
                      <MenuItem
                        label={t("canvas.link.reverse")}
                        onSelect={() => {
                          apply(reverseLink(docRef.current, id));
                          fireSelectEdge(id);
                          setEdgeMenu(null);
                        }}
                      />
                      {link?.curve !== undefined || link?.c1 || link?.c2 ? (
                        <MenuItem
                          label={t("canvas.link.resetCurve")}
                          onSelect={() => {
                            patch({ curve: undefined });
                            fireSelectEdge(id);
                            setEdgeMenu(null);
                          }}
                        />
                      ) : null}
                      <MenuSeparator />
                      <MenuLabel>{t("canvas.link.arrowheads")}</MenuLabel>
                      <div className="mm-menu-row">
                        {(
                          [
                            ["to", "→"],
                            ["from", "←"],
                            ["both", "↔"],
                            ["none", "—"],
                          ] as const
                        ).map(([arrow, glyph]) => (
                          <button
                            key={arrow}
                            type="button"
                            className="mm-menu-chip"
                            aria-label={t("canvas.arrowheadsNamed", { arrow })}
                            aria-pressed={(link?.arrow ?? "to") === arrow}
                            data-on={(link?.arrow ?? "to") === arrow || undefined}
                            onClick={() => patch({ arrow })}
                          >
                            {glyph}
                          </button>
                        ))}
                      </div>
                      <MenuLabel>{t("canvas.link.line")}</MenuLabel>
                      <div className="mm-menu-row">
                        {(["dashed", "solid", "dotted"] as const).map((dash) => (
                          <button
                            key={dash}
                            type="button"
                            className="mm-menu-chip"
                            aria-label={t("canvas.link.lineStyle", { style: dash })}
                            aria-pressed={(link?.dash ?? "dashed") === dash}
                            data-on={(link?.dash ?? "dashed") === dash || undefined}
                            onClick={() => patch({ dash })}
                          >
                            {dash}
                          </button>
                        ))}
                      </div>
                      <MenuLabel>{t("panel.type")}</MenuLabel>
                      <div className="mm-menu-row">
                        {(
                          ["relates-to", "depends-on", "causes", "supports", "blocks"] as const
                        ).map(
                          // `kind`, not `t` — the loop variable shadowed the translation function, which
                          // is why the aria-label below stayed hardcoded through the first canvas pass.
                          (kind) => (
                            <button
                              key={kind}
                              type="button"
                              className="mm-menu-chip"
                              aria-label={t("canvas.link.typeNamed", { type: kind })}
                              aria-pressed={(link?.type ?? "relates-to") === kind}
                              data-on={(link?.type ?? "relates-to") === kind || undefined}
                              onClick={() => patch({ type: kind })}
                            >
                              {kind}
                            </button>
                          ),
                        )}
                      </div>
                      <MenuSeparator />
                      <MenuItem
                        label={t("panel.deleteRelationship")}
                        danger
                        onSelect={() => {
                          apply(deleteLink(docRef.current, id));
                          setEdgeMenu(null);
                        }}
                      />
                    </>
                  );
                })()}
              </ContextMenu>
            ) : null}
            {menu && !readOnly ? (
              <ContextMenu
                x={menu.x}
                y={menu.y}
                onClose={() => setMenu(null)}
                menuAriaLabel={t("canvas.menu.topicActions")}
                sheet={isMobile}
              >
                {(() => {
                  const id = menu.id;
                  // Bulk menu: when the right-clicked node is part of a multi-selection, operate on the
                  // whole set (the natural mouse path for batch work — was previously impossible because
                  // right-click collapsed the selection). Reuses the existing bulk ops.
                  const selSet = selectedIdsRef.current;
                  if (selSet.size > 1 && selSet.has(id)) {
                    const selIds = [...selSet];
                    return (
                      <BulkNodeMenu
                        ids={selIds}
                        getDoc={() => docRef.current}
                        apply={apply}
                        onDelete={() => deleteSelectionWithUndo()}
                        onCopy={() => {
                          const copyIds = maximalBranchIds(docRef.current, selIds);
                          const copied = copyIds
                            .map((cid) => findAnyNode(docRef.current, cid))
                            .filter((n): n is MapNode => Boolean(n))
                            .map((n) => structuredClone(n));
                          if (copied.length > 0) {
                            invalidateCalloutPaste();
                            setBranches(copied);
                            onHintRef.current?.(
                              t("canvas.hint.branchCopied", { n: copied.length }),
                            );
                          }
                        }}
                        onCut={() => {
                          const cutIds = maximalBranchIds(docRef.current, selIds).filter(
                            (cid) => cid !== docRef.current.root.id,
                          );
                          if (cutIds.length === 0) {
                            onHintRef.current?.(t("canvas.hint.cannotCutRoot"));
                            return;
                          }
                          const cutNodes = cutIds
                            .map((cid) => findAnyNode(docRef.current, cid))
                            .filter((n): n is MapNode => Boolean(n))
                            .map((n) => structuredClone(n));
                          if (cutNodes.length === 0) return;
                          invalidateCalloutPaste();
                          setBranches(cutNodes);
                          const r =
                            cutIds.length > 1
                              ? deleteNodes(docRef.current, cutIds)
                              : deleteNode(docRef.current, cutIds[0]);
                          if (r.doc !== docRef.current) apply(r);
                          onHintRef.current?.(t("canvas.hint.branchCut", { n: cutNodes.length }));
                        }}
                      />
                    );
                  }
                  type TopicMenuItem = [
                    label: string,
                    fn: () => void,
                    shortcut?: string,
                    danger?: boolean,
                  ];
                  const calloutHit = locateInCallouts(docRef.current, id);
                  const isCalloutRoot = calloutHit?.kind === "callout";
                  const inCalloutSubtree = calloutHit !== null;
                  const node = findNodeOrCalloutAsMapNode(docRef.current, id);
                  const isRoot = id === docRef.current.root.id;
                  const clips = getBranches();
                  const calloutClip = getCopiedCallout();
                  const calloutFresh = isCalloutClipboardFresh();
                  const isFloatingTop = (docRef.current.floatingTopics ?? []).some(
                    (f) => f.id === id,
                  );
                  // MindManager-style grouped topic context menu:
                  // 1) Create & edit, 2) Clipboard, 3) Content & structure, 4) Branch & arrange, 5) Delete.
                  // Shortcuts travel with each row so they remain visible across every locale (en / zh-TW).
                  const rawGroups: TopicMenuItem[][] = [
                    [
                      [
                        t("canvas.menu.addChild"),
                        () => {
                          const d = docRef.current;
                          apply(
                            addChildAny(
                              d,
                              id,
                              id === d.root.id ? t("canvas.topic.main") : t("canvas.topic.sub"),
                            ),
                            true,
                          );
                        },
                        "Insert",
                      ],
                      [
                        t("canvas.menu.addSibling"),
                        () => {
                          const d = docRef.current;
                          const isMain = id === d.root.id || findParent(d, id)?.id === d.root.id;
                          apply(
                            addSiblingAny(
                              d,
                              id,
                              isMain ? t("canvas.topic.main") : t("canvas.topic.sub"),
                              false,
                            ),
                            true,
                          );
                        },
                        "Enter",
                      ],
                      ...(!isRoot && !isCalloutRoot
                        ? ([
                            [
                              t("canvas.node.addParent"),
                              () => {
                                const d = docRef.current;
                                const isMain = findParent(d, id)?.id === d.root.id;
                                apply(
                                  insertParentAny(
                                    d,
                                    id,
                                    isMain ? t("canvas.topic.main") : t("canvas.topic.sub"),
                                  ),
                                  true,
                                );
                              },
                            ],
                          ] as TopicMenuItem[])
                        : []),
                      [t("common.rename"), () => startEdit(id), "F2"],
                    ],
                    [
                      ...(isCalloutRoot
                        ? ([
                            [
                              t("canvas.menu.cutCallout"),
                              () => handleCutCallout(calloutHit.host.id, id),
                              "Ctrl/⌘+X",
                            ],
                            [
                              t("canvas.menu.copyCallout"),
                              () => handleCopyCallout(calloutHit.host.id, id),
                              "Ctrl/⌘+C",
                            ],
                          ] as TopicMenuItem[])
                        : ([
                            ...(!isRoot
                              ? ([
                                  [
                                    t("canvas.menu.cutBranch"),
                                    () => {
                                      const n = findNodeOrCalloutAsMapNode(docRef.current, id);
                                      if (!n) return;
                                      invalidateCalloutPaste();
                                      setBranches([structuredClone(n)]);
                                      apply(removeAny(docRef.current, id));
                                      onHintRef.current?.(t("canvas.hint.branchCut", { n: 1 }));
                                    },
                                    "Ctrl/⌘+X",
                                  ],
                                ] as TopicMenuItem[])
                              : []),
                            [
                              t("canvas.menu.copyBranch"),
                              () => {
                                const n = findNodeOrCalloutAsMapNode(docRef.current, id);
                                if (n) {
                                  invalidateCalloutPaste();
                                  setBranches([structuredClone(n)]);
                                  onHintRef.current?.(t("canvas.hint.branchCopied", { n: 1 }));
                                }
                              },
                              "Ctrl/⌘+C",
                            ],
                          ] as TopicMenuItem[])),
                      ...(calloutClip && (calloutFresh || !clips.length)
                        ? ([
                            [
                              t("canvas.menu.pasteCallout"),
                              () => handlePasteCallout(id),
                              "Ctrl/⌘+V",
                            ],
                            [
                              t("canvas.menu.pasteAsTopic"),
                              () => {
                                apply(
                                  addSubtreeAny(docRef.current, id, [
                                    calloutToMapNodeFresh(calloutClip),
                                  ]),
                                );
                                onHintRef.current?.(t("canvas.hint.branchPasted", { n: 1 }));
                              },
                              "Ctrl/⌘+Shift+V",
                            ],
                            [
                              t("canvas.menu.pasteAsNextTopic"),
                              () => {
                                apply(pasteCalloutAsNextSibling(docRef.current, id, calloutClip));
                                onHintRef.current?.(
                                  isCalloutRoot
                                    ? t("canvas.hint.calloutPasted")
                                    : t("canvas.hint.branchPasted", { n: 1 }),
                                );
                              },
                              "Ctrl/⌘+Alt+V",
                            ],
                          ] as TopicMenuItem[])
                        : clips.length
                          ? ([
                              [
                                t("canvas.menu.pasteBranches", { n: clips.length }),
                                () => apply(addSubtreeAny(docRef.current, id, clips)),
                                "Ctrl/⌘+V",
                              ],
                              [
                                t("canvas.menu.pasteAsCallout"),
                                () => {
                                  apply(pasteNodesAsCallouts(docRef.current, id, clips));
                                  onHintRef.current?.(t("canvas.hint.calloutPasted"));
                                },
                                "Ctrl/⌘+Shift+V",
                              ],
                              [
                                t("canvas.menu.pasteAsNextTopic"),
                                () => {
                                  apply(pasteSubtreeAsNextSibling(docRef.current, id, clips));
                                  onHintRef.current?.(
                                    t("canvas.hint.branchPasted", { n: clips.length }),
                                  );
                                },
                                "Ctrl/⌘+Alt+V",
                              ],
                            ] as TopicMenuItem[])
                          : []),
                    ],
                    [
                      [t("canvas.menu.addNote"), () => openAndFocusNote(id)],
                      [
                        t("panel.topicInfo"),
                        () => {
                          selectOnly(id);
                          fireSelect(id);
                          onOpenInfoRef.current?.();
                        },
                      ],
                      [
                        t("canvas.menu.linkTo"),
                        () => {
                          setLinkingFrom(id);
                          onHintRef.current?.(t("canvas.hint.linkingPointer"));
                        },
                        "Ctrl/⌘+Shift+L",
                      ],
                      [t("canvas.menu.addCallout"), () => handleAddCallout(id)],
                      ...(!inCalloutSubtree
                        ? ([
                            [
                              t("canvas.menu.groupInBoundary"),
                              () => apply(groupBranch(docRef.current, id)),
                            ],
                            [
                              t("canvas.menu.summarizeBranch"),
                              () => apply(groupSummary(docRef.current, id)),
                            ],
                          ] as TopicMenuItem[])
                        : []),
                    ],
                    [
                      [
                        t("cmd.copy-format"),
                        () => {
                          const fmt = extractNodeFormat(docRef.current, id);
                          if (fmt) {
                            copiedFormatRef.current = fmt;
                            onHintRef.current?.(t("canvas.hint.formatCopied"));
                          }
                        },
                      ],
                      ...(copiedFormatRef.current
                        ? ([
                            [
                              t("cmd.paste-format"),
                              () => {
                                if (!copiedFormatRef.current) return;
                                const r = applyCopiedFormat(
                                  docRef.current,
                                  [id],
                                  copiedFormatRef.current,
                                );
                                if (r.doc !== docRef.current) apply(r);
                              },
                            ],
                          ] as TopicMenuItem[])
                        : []),
                      ...(!isRoot && !inCalloutSubtree
                        ? ([
                            [
                              t("canvas.menu.applyStyleToLevel"),
                              () => {
                                const r = applyFormatToSameLevel(docRef.current, id);
                                if (r.doc !== docRef.current) {
                                  apply(r);
                                  onHintRef.current?.(t("canvas.hint.styleAppliedLevel"));
                                }
                              },
                            ],
                          ] as TopicMenuItem[])
                        : []),
                      ...(!inCalloutSubtree && (node?.children.length ?? 0) > 0
                        ? ([
                            [
                              t("canvas.menu.applyStyleToBranch"),
                              () => {
                                const r = applyFormatToBranch(docRef.current, id);
                                if (r.doc !== docRef.current) {
                                  apply(r);
                                  onHintRef.current?.(t("canvas.hint.styleAppliedBranch"));
                                }
                              },
                            ],
                          ] as TopicMenuItem[])
                        : []),
                    ],
                    [
                      [
                        t("canvas.menu.collapseExpand"),
                        () => apply(toggleCollapseAny(docRef.current, id)),
                      ],
                      ...(!inCalloutSubtree && (node?.children.length ?? 0) > 0
                        ? ([
                            [t("canvas.menu.exportBranch"), () => onExportBranchRef.current?.(id)],
                          ] as TopicMenuItem[])
                        : []),
                      ...(!inCalloutSubtree
                        ? ([
                            [
                              node?.locked
                                ? t("canvas.menu.unlockPosition")
                                : t("canvas.menu.lockPosition"),
                              () => apply(toggleLocked(docRef.current, id)),
                            ],
                          ] as TopicMenuItem[])
                        : []),
                      ...(isFloatingTop
                        ? ([
                            [
                              t("canvas.menu.reattach"),
                              () => apply(reparent(docRef.current, id, docRef.current.root.id)),
                            ],
                            [
                              t("canvas.menu.flipFloatingSide"),
                              () => apply(toggleFloatingSide(docRef.current, id)),
                            ],
                            ...(node?.pos
                              ? ([
                                  [
                                    t("canvas.menu.resetFloatingPos"),
                                    () => apply(clearFloatingPos(docRef.current, id)),
                                  ],
                                ] as TopicMenuItem[])
                              : []),
                          ] as TopicMenuItem[])
                        : !isRoot && !inCalloutSubtree
                          ? ([
                              [
                                t("canvas.menu.detach"),
                                () => apply(detachBranch(docRef.current, id)),
                              ],
                            ] as TopicMenuItem[])
                          : []),
                    ],
                    [[t("common.delete"), () => deleteNodeWithUndo(id), "Del", true]],
                  ];
                  const groups = rawGroups.filter((g) => g.length > 0);
                  // Live marker/priority state so the quick-setters reflect the node (and toggle off).
                  const activeMarkers = node?.icons ?? [];
                  const curPriority = node?.task?.priority;
                  return (
                    <>
                      {groups.map((group, gi) => (
                        <Fragment key={group[0][0]}>
                          {gi > 0 && <MenuSeparator />}
                          {group.map(([label, fn, shortcut, danger]) => (
                            <MenuItem
                              key={label}
                              label={label}
                              danger={danger}
                              shortcut={shortcut}
                              onSelect={fn}
                            />
                          ))}
                        </Fragment>
                      ))}
                      {node && node.children.length > 0
                        ? (() => {
                            const { maxDepth, descendants } = branchDepthInfo(node);
                            const maxChip = Math.min(maxDepth, 5);
                            const levels = Array.from({ length: maxChip }, (_, i) => i + 1);
                            return (
                              <>
                                <MenuSeparator />
                                <MenuLabel>
                                  {t("canvas.menu.expandLevels", { n: descendants })}
                                </MenuLabel>
                                <div className="mm-menu-row">
                                  <button
                                    type="button"
                                    className="mm-menu-chip"
                                    title={t("canvas.menu.collapseTopicTitle")}
                                    onClick={() =>
                                      apply(expandBranchToLevel(docRef.current, id, 0))
                                    }
                                  >
                                    {t("canvas.menu.collapseTopic")}
                                  </button>
                                  {levels.map((lvl) => (
                                    <button
                                      key={lvl}
                                      type="button"
                                      className="mm-menu-chip"
                                      title={t("canvas.menu.showLevel", { n: lvl })}
                                      onClick={() =>
                                        apply(expandBranchToLevel(docRef.current, id, lvl))
                                      }
                                    >
                                      {t("canvas.menu.levelChip", { n: lvl })}
                                    </button>
                                  ))}
                                  <button
                                    type="button"
                                    className="mm-menu-chip"
                                    title={t("canvas.menu.showAllLevelsTitle")}
                                    onClick={() =>
                                      apply(
                                        expandBranchToLevel(
                                          docRef.current,
                                          id,
                                          Number.POSITIVE_INFINITY,
                                        ),
                                      )
                                    }
                                  >
                                    {t("canvas.menu.showAllLevels")}
                                  </button>
                                  <button
                                    type="button"
                                    className="mm-menu-chip"
                                    title={t("canvas.menu.nextLevel")}
                                    onClick={() => apply(expandNextLevel(docRef.current, id))}
                                  >
                                    {t("canvas.menu.nextLevel")}
                                  </button>
                                  <button
                                    type="button"
                                    className="mm-menu-chip"
                                    title={t("canvas.menu.collapseBranchTitle")}
                                    onClick={() => apply(collapseBranchDeep(docRef.current, id))}
                                  >
                                    {t("canvas.menu.collapseBranch")}
                                  </button>
                                </div>
                              </>
                            );
                          })()
                        : null}
                      <MenuSeparator />
                      {/* Inline marker quick-setter (the "Set marker" submenu): toggle several without
                      closing, mirroring the inspector's MarkerBar but reachable in one right-click. */}
                      <MenuLabel>{t("common.markers")}</MenuLabel>
                      <div className="mm-menu-row">
                        {MARKER_PALETTE.map((m) => {
                          const on = activeMarkers.includes(m);
                          return (
                            <button
                              key={m}
                              type="button"
                              className="mm-menu-chip"
                              aria-pressed={on}
                              aria-label={
                                on
                                  ? t("canvas.removeMarkerNamed", { marker: m })
                                  : t("canvas.addMarkerNamed", { marker: m })
                              }
                              data-on={on || undefined}
                              onClick={() => apply(toggleIconAny(docRef.current, id, m))}
                            >
                              {markerImage(m) ? (
                                <img
                                  src={markerImage(m) as string}
                                  alt={m}
                                  width={16}
                                  height={16}
                                />
                              ) : (
                                m
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {/* Inline priority quick-setter (the "Set priority" submenu). */}
                      <MenuLabel>{t("common.priority")}</MenuLabel>
                      <div className="mm-menu-row">
                        {PRIORITY_LEVELS.map((p) => (
                          <button
                            key={p}
                            type="button"
                            className="mm-menu-chip"
                            aria-pressed={curPriority === p}
                            data-on={curPriority === p || undefined}
                            onClick={() =>
                              apply(
                                setPriorityAny(
                                  docRef.current,
                                  id,
                                  curPriority === p ? undefined : p,
                                ),
                              )
                            }
                          >
                            {priorityLabel(p)}
                          </button>
                        ))}
                        <button
                          type="button"
                          className="mm-menu-chip"
                          aria-pressed={!curPriority}
                          data-on={!curPriority || undefined}
                          onClick={() => apply(setPriorityAny(docRef.current, id, undefined))}
                        >
                          {t("common.none")}
                        </button>
                      </div>
                      <MenuTagsSection
                        ids={[id]}
                        getDoc={() => docRef.current}
                        apply={(res) => apply(res)}
                        activeTags={findNodeOrCalloutAsMapNode(docRef.current, id)?.tags ?? []}
                      />
                      {/* "Move project" (item 14): shift every task date in THIS branch by a preset,
                        preserving relative offsets. Shown only when the branch actually has dated
                        tasks. The shiftDates op is a no-op when nothing's dated, so this stays honest. */}
                      {(() => {
                        let hasDated = false;
                        const scope = findNodeOrCalloutAsMapNode(docRef.current, id);
                        const checkCallouts = (
                          list?: {
                            task?: { start?: string; due?: string };
                            children?: typeof docRef.current.root.children;
                            callouts?: unknown;
                          }[],
                        ) => {
                          for (const co of list ?? []) {
                            if (co.task?.start || co.task?.due) hasDated = true;
                            for (const ch of co.children ?? []) checkNode(ch);
                            checkCallouts(co.callouts as typeof list);
                          }
                        };
                        const checkNode = (n: typeof docRef.current.root) => {
                          if (n.task?.start || n.task?.due) hasDated = true;
                          checkCallouts(n.callouts);
                          for (const ch of n.children) checkNode(ch);
                        };
                        if (scope) checkNode(scope);
                        if (!hasDated) return null;
                        return (
                          <>
                            <MenuLabel>{t("canvas.menu.shiftDates")}</MenuLabel>
                            <div className="mm-menu-row">
                              {(
                                [
                                  [t("canvas.menu.shiftMinus1w"), -7],
                                  [t("canvas.menu.shiftMinus1d"), -1],
                                  [t("canvas.menu.shift1d"), 1],
                                  [t("canvas.menu.shift1w"), 7],
                                  [t("canvas.menu.shift1mo"), 30],
                                ] as const
                              ).map(([label, days]) => (
                                <button
                                  key={label}
                                  type="button"
                                  className="mm-menu-chip"
                                  aria-label={t("canvas.menu.shiftDatesBy", { n: days })}
                                  onClick={() => apply(shiftDatesAny(docRef.current, days, id))}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </>
                        );
                      })()}
                      <MenuSeparator />
                      <label
                        className="mm-menu-label"
                        style={{ display: "block", textTransform: "none", letterSpacing: 0 }}
                      >
                        {t("canvas.menu.branchLayout")}
                        <select
                          className="mm-select"
                          defaultValue={findNode(docRef.current, menu.id)?.layout ?? ""}
                          onChange={(e) => {
                            apply(
                              setNodeLayout(docRef.current, menu.id, e.target.value || undefined),
                            );
                            setMenu(null);
                          }}
                          style={{ width: "100%", marginTop: 4 }}
                        >
                          <option value="">{t("canvas.branchLayout.default")}</option>
                          <option value="org-down">{t("toolbar.orgChart")}</option>
                          <option value="org-up">{t("toolbar.orgChart2")}</option>
                          <option value="right">{t("cmd.layout.right")}</option>
                          <option value="left">{t("cmd.layout.left")}</option>
                          <option value="radial">{t("canvas.branchLayout.radial")}</option>
                          <option value="timeline">{t("cmd.layout.timeline")}</option>
                          <option value="fishbone">{t("cmd.layout.fishbone")}</option>
                          <option value="grid">{t("common.grid")}</option>
                          <option value="brace">{t("canvas.branchLayout.brace")}</option>
                        </select>
                      </label>
                      {/* Map side — pin a main branch to a half of the two-sided map (else auto-balance).
                      Only meaningful for a root child in the "side" layout. */}
                      {direction === "side" &&
                      !renderDoc.meta?.freeform &&
                      renderDoc.root.children.some((c) => c.id === menu.id) ? (
                        <label
                          className="mm-menu-label"
                          style={{ display: "block", textTransform: "none", letterSpacing: 0 }}
                        >
                          {t("canvas.menu.mapSide")}
                          <select
                            className="mm-select"
                            defaultValue={findNode(docRef.current, menu.id)?.side ?? ""}
                            onChange={(e) => {
                              const v = e.target.value;
                              apply(
                                setNodeSide(
                                  docRef.current,
                                  menu.id,
                                  v === "left" || v === "right" ? v : undefined,
                                ),
                              );
                              setMenu(null);
                            }}
                            style={{ width: "100%", marginTop: 4 }}
                          >
                            <option value="">{t("canvas.branchSide.auto")}</option>
                            <option value="left">{t("canvas.branchSide.left")}</option>
                            <option value="right">{t("canvas.branchSide.right")}</option>
                          </select>
                        </label>
                      ) : null}
                      <MenuLabel>{t("common.branchColour")}</MenuLabel>
                      <div className="mm-menu-row">
                        {["#c2701a", "#3f6fb0", "#1b8a5e", "#b23b6a", "#8a6d2f", "#6a5acd"].map(
                          (c) => {
                            const curColor = isCalloutRoot
                              ? calloutHit.callout.color
                              : calloutHit?.kind === "callout-node"
                                ? calloutHit.rootCallout.color
                                : findNode(docRef.current, id)?.branchColor;
                            const on = curColor === c;
                            return (
                              <button
                                key={c}
                                type="button"
                                className="mm-menu-chip"
                                aria-label={t("canvas.menu.branchColourNamed", { colour: c })}
                                aria-pressed={on}
                                data-on={on || undefined}
                                onClick={() =>
                                  apply(setBranchColorAny(docRef.current, id, on ? "" : c))
                                }
                                style={{ background: c, width: 18, height: 18, padding: 0 }}
                              />
                            );
                          },
                        )}
                        <button
                          type="button"
                          className="mm-menu-chip"
                          onClick={() => apply(setBranchColorAny(docRef.current, id, ""))}
                        >
                          {t("panel.default")}
                        </button>
                      </div>
                      <MenuLabel>{t("canvas.menu.branchLine")}</MenuLabel>
                      <div className="mm-menu-row">
                        {(
                          [
                            ["solid", t("panel.solid")],
                            ["dashed", t("panel.dashed")],
                            ["dotted", t("panel.dotted")],
                          ] as const
                        ).map(([d, dLbl]) => {
                          const on = (effectiveLineDash(docRef.current, id) ?? "solid") === d;
                          return (
                            <button
                              key={d}
                              type="button"
                              className="mm-menu-chip"
                              aria-pressed={on}
                              data-on={on || undefined}
                              onClick={() => apply(setLineDash(docRef.current, id, d))}
                            >
                              {dLbl}
                            </button>
                          );
                        })}
                      </div>
                      {(() => {
                        const curImg = findNodeOrCalloutAsMapNode(docRef.current, id)?.image;
                        if (!curImg) return null;
                        const curPos = curImg.position ?? "top";
                        return (
                          <>
                            <MenuLabel>{t("canvas.img.size")}</MenuLabel>
                            <div className="mm-menu-row">
                              {(
                                [
                                  [120, t("canvas.img.small")],
                                  [220, t("canvas.img.medium")],
                                  [360, t("canvas.img.large")],
                                  [520, t("canvas.img.xlarge")],
                                ] as const
                              ).map(([w, lbl]) => {
                                const on = Math.abs((curImg.width ?? 120) - w) <= 12;
                                return (
                                  <button
                                    key={w}
                                    type="button"
                                    className="mm-menu-chip"
                                    aria-pressed={on}
                                    data-on={on || undefined}
                                    onClick={() => {
                                      const scaled = scaleImageToWidth(curImg, w);
                                      measuredCacheRef.current.delete(id);
                                      apply(
                                        resizeImageAny(
                                          docRef.current,
                                          id,
                                          scaled.width ?? w,
                                          scaled.height ?? w,
                                        ),
                                      );
                                    }}
                                  >
                                    {lbl}
                                  </button>
                                );
                              })}
                            </div>
                            <MenuLabel>{t("canvas.img.position")}</MenuLabel>
                            <div className="mm-menu-row">
                              {(
                                [
                                  ["top", t("canvas.img.posTop")],
                                  ["bottom", t("canvas.img.posBottom")],
                                  ["left", t("canvas.img.posLeft")],
                                  ["right", t("canvas.img.posRight")],
                                ] as const
                              ).map(([pos, lbl]) => {
                                const on = curPos === pos;
                                return (
                                  <button
                                    key={pos}
                                    type="button"
                                    className="mm-menu-chip"
                                    aria-pressed={on}
                                    data-on={on || undefined}
                                    onClick={() => {
                                      measuredCacheRef.current.delete(id);
                                      apply(setImagePositionAny(docRef.current, id, pos));
                                    }}
                                  >
                                    {lbl}
                                  </button>
                                );
                              })}
                            </div>
                            <MenuItem
                              danger
                              onSelect={() => {
                                measuredCacheRef.current.delete(id);
                                apply(setImageAny(docRef.current, id, undefined));
                              }}
                            >
                              {t("canvas.img.remove")}
                            </MenuItem>
                          </>
                        );
                      })()}
                      {/* Roll-up (mirror another map) — bind this topic to a source map so its children
                        mirror that map; shown only when the library has other maps (I11). */}
                      {libraryMaps.length > 0 ? (
                        <>
                          <MenuLabel>{t("toolbar.rollUpMirrorAnotherMap")}</MenuLabel>
                          <div style={{ padding: "2px 6px" }}>
                            <select
                              className="mm-select"
                              style={{ width: "100%" }}
                              value={findNode(docRef.current, id)?.rollup ?? ""}
                              onChange={(e) => {
                                apply(setRollup(docRef.current, id, e.target.value || undefined));
                                setMenu(null);
                              }}
                              aria-label={t("toolbar.bindRollUpSource")}
                            >
                              {findNode(docRef.current, id)?.rollup ? (
                                <option value="">{t("toolbar.unbind")}</option>
                              ) : (
                                <option value="">{t("toolbar.bindSourceMap")}</option>
                              )}
                              {libraryMaps
                                .filter((mm) => mm.id !== docRef.current.id)
                                .map((mm) => (
                                  <option key={mm.id} value={mm.id}>
                                    {mm.title || t("common.untitled")}
                                  </option>
                                ))}
                            </select>
                          </div>
                        </>
                      ) : null}
                    </>
                  );
                })()}
              </ContextMenu>
            ) : null}
            {/* Empty-pane right-click menu — the one canvas surface that did nothing on right-click. */}
            {paneMenu && !readOnly ? (
              <ContextMenu
                x={paneMenu.x}
                y={paneMenu.y}
                onClose={() => setPaneMenu(null)}
                menuAriaLabel={t("canvas.menu.canvasActions")}
                sheet={isMobile}
              >
                <MenuItem
                  label={t("canvas.pane.addTopic")}
                  onSelect={() => {
                    const p = screenToFlowPosition({ x: paneMenu.x, y: paneMenu.y });
                    apply(
                      addFloatingTopicAt(docRef.current, "", { x: p.x - 60, y: p.y - 18 }),
                      true,
                    );
                  }}
                />
                {getBranches().length ? (
                  <MenuItem
                    label={t("canvas.menu.pasteBranches", { n: getBranches().length })}
                    onSelect={() => {
                      const clips = getBranches();
                      if (clips.length === 0) return;
                      // Drop each copied branch in as a floating topic at the right-clicked point,
                      // folded into one undo step.
                      const p = screenToFlowPosition({ x: paneMenu.x, y: paneMenu.y });
                      let doc = docRef.current;
                      clips.forEach((c, idx) => {
                        const r = pasteBranch(doc, null, c);
                        doc = r.doc;
                        if (r.selectId) {
                          doc = setNodePos(
                            doc,
                            r.selectId,
                            Math.round(p.x - 60),
                            Math.round(p.y - 18 + idx * 44),
                          ).doc;
                        }
                      });
                      apply({ doc });
                    }}
                  />
                ) : null}
                <MenuSeparator />
                <MenuItem
                  label={t("canvas.pane.fitToView")}
                  onSelect={() =>
                    fitView({
                      duration: reducedMotionRef.current ? 0 : motion.dur.fit,
                      maxZoom: FIT_MAX_ZOOM,
                    })
                  }
                />
                <MenuItem
                  label={t("canvas.pane.resetZoom")}
                  onSelect={() =>
                    zoomTo(1, { duration: reducedMotionRef.current ? 0 : motion.dur.viewport })
                  }
                />
              </ContextMenu>
            ) : null}
            {/* Right-click menu for a boundary / summary / callout overlay (recolour · shape · delete).
              The overlay was selected on open, so the selection-based ops target it. */}
            {overlayMenu && !readOnly ? (
              <ContextMenu
                x={overlayMenu.x}
                y={overlayMenu.y}
                onClose={() => setOverlayMenu(null)}
                menuAriaLabel={t("canvas.menu.overlayActions")}
                sheet={isMobile}
              >
                {(() => {
                  const ov = overlayMenu.overlay;
                  const recolour = (c: string) => {
                    withSelectedOverlay((s) => OVERLAY_OPS[s.kind].color(docRef.current, s, c));
                    fireSelectOverlay(ov);
                    setOverlayMenu(null);
                  };
                  const SHAPES = [
                    ["roundRect", t("panel.rounded")],
                    ["rect", t("canvas.shape.square")],
                    ["ellipse", t("toolbar.ellipse")],
                    ["cloud", t("canvas.shape.cloud")],
                    ["polygon", t("canvas.shape.polygon")],
                  ] as const;
                  const DASHES = [
                    ["solid", t("panel.solid")],
                    ["dashed", t("panel.dashed")],
                    ["dotted", t("panel.dotted")],
                  ] as const;
                  return (
                    <>
                      {ov.kind === "boundary" || ov.kind === "summary" ? (
                        <>
                          <MenuItem
                            label={t("canvas.link.editLabel")}
                            onSelect={() => {
                              if (ov.kind === "boundary") setEditingBoundaryId(ov.id);
                              else setEditingSummaryId(ov.id);
                              setOverlayMenu(null);
                            }}
                          />
                          <MenuSeparator />
                        </>
                      ) : null}
                      <MenuLabel>{t("canvas.shape.recolour")}</MenuLabel>
                      <div className="mm-menu-row">
                        {colors.strokeSwatches.map((c) => (
                          <button
                            key={c}
                            type="button"
                            className="mm-menu-chip"
                            aria-label={t("common.colourNamed", { colour: c })}
                            style={{ background: c }}
                            onClick={() => recolour(c)}
                          />
                        ))}
                        <button type="button" className="mm-menu-chip" onClick={() => recolour("")}>
                          {t("panel.default")}
                        </button>
                      </div>
                      {ov.kind === "boundary" ? (
                        <>
                          <MenuLabel>{t("panel.shape")}</MenuLabel>
                          <div className="mm-menu-row">
                            {SHAPES.map(([sh, lbl]) => (
                              <button
                                key={sh}
                                type="button"
                                className="mm-menu-chip"
                                onClick={() => {
                                  withSelectedOverlay((s) =>
                                    setBoundaryShape(docRef.current, s.id, sh),
                                  );
                                  fireSelectOverlay(ov);
                                  setOverlayMenu(null);
                                }}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                          <MenuLabel>{t("panel.outline")}</MenuLabel>
                          <div className="mm-menu-row">
                            {DASHES.map(([d, dLbl]) => (
                              <button
                                key={d}
                                type="button"
                                className="mm-menu-chip"
                                onClick={() => {
                                  withSelectedOverlay((s) =>
                                    setBoundaryDash(docRef.current, s.id, d),
                                  );
                                  fireSelectOverlay(ov);
                                  setOverlayMenu(null);
                                }}
                              >
                                {dLbl}
                              </button>
                            ))}
                          </div>
                        </>
                      ) : null}
                      <MenuSeparator />
                      <MenuItem
                        label={t("common.delete")}
                        danger
                        onSelect={() => {
                          deleteSelectedOverlay();
                          setOverlayMenu(null);
                        }}
                      />
                    </>
                  );
                })()}
              </ContextMenu>
            ) : null}
            {linkingFrom ? (
              <div
                style={{
                  position: "absolute",
                  top: 8,
                  left: "50%",
                  transform: "translateX(-50%)",
                  zIndex: 20,
                  padding: "5px 12px",
                  background: `var(--mm-root-bg, ${colors.menu.linkBg})`,
                  color: `var(--mm-root-color, ${colors.menu.linkColor})`,
                  borderRadius: 8,
                  font: "13px system-ui, sans-serif",
                  boxShadow: "0 2px 10px #0004",
                  pointerEvents: "none",
                }}
              >
                {t("canvas.hint.clickTargetToLink")}
              </div>
            ) : null}
            {formatPainterMode !== "off" ? (
              <div
                style={{
                  position: "absolute",
                  top: 10,
                  left: "50%",
                  transform: "translateX(-50%)",
                  zIndex: 55,
                  padding: "6px 14px",
                  background: "rgba(15, 23, 42, 0.9)",
                  color: "#f8fafc",
                  borderRadius: 8,
                  font: "600 12.5px system-ui, sans-serif",
                  boxShadow: "0 2px 10px rgba(0,0,0,0.25)",
                  pointerEvents: "none",
                }}
              >
                🖌{" "}
                {t(
                  formatPainterMode === "locked"
                    ? "canvas.hint.formatPainterLocked"
                    : "canvas.hint.formatPainter",
                )}
              </div>
            ) : null}
            {fileDragOver ? (
              <div
                style={{
                  position: "absolute",
                  inset: 12,
                  zIndex: 60,
                  borderRadius: 12,
                  border: "2px dashed var(--ed-accent, #2563eb)",
                  background: "rgba(15, 23, 42, 0.14)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  pointerEvents: "none",
                }}
              >
                <div
                  style={{
                    padding: "10px 18px",
                    borderRadius: 10,
                    background: "rgba(15, 23, 42, 0.9)",
                    color: "#f8fafc",
                    fontSize: 13.5,
                    fontWeight: 600,
                    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.25)",
                  }}
                >
                  ⤓ {t("canvas.drop.overlay")}
                </div>
              </div>
            ) : null}
          </div>
          <StatusBar
            topics={nodes.length}
            selected={selectedIds.size}
            activeView={activeView}
            onSetView={onSetView}
            compact={isMobile}
            zoom={{
              zoomIn: () =>
                void zoomIn({ duration: reducedMotionRef.current ? 0 : motion.dur.viewport }),
              zoomOut: () =>
                void zoomOut({ duration: reducedMotionRef.current ? 0 : motion.dur.viewport }),
              setZoom: (z) => runCoalesced("zoom", () => void zoomTo(z, { duration: 0 })),
              reset: () =>
                zoomTo(1, { duration: reducedMotionRef.current ? 0 : motion.dur.viewport }),
              fitMap: () =>
                fitView({
                  duration: reducedMotionRef.current ? 0 : motion.dur.fit,
                  maxZoom: FIT_MAX_ZOOM,
                }),
              fitSelection: () => {
                const ids = [...selectedIds];
                if (ids.length)
                  fitView({
                    nodes: ids.map((id) => ({ id })),
                    duration: reducedMotionRef.current ? 0 : motion.dur.fit,
                    maxZoom: 1.5,
                  });
              },
              minimapOpen,
              toggleMinimap,
            }}
          />
        </section>
      </LinkEditContext.Provider>
    </EditingContext.Provider>
  );
}

export function FlowMindMap(props: MindMapProps) {
  return (
    <ReactFlowProvider>
      <FlowInner key={props.doc.id} {...props} />
    </ReactFlowProvider>
  );
}
