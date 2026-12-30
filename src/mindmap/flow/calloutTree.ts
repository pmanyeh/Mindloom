import { MARKER_GROUPS, markerGroupOf, toggleMarkerInList } from "../../icons";
import { isDangerousUrl } from "../../io/urlSafety";
import type {
  Callout,
  CrossLink,
  ImagePosition,
  MapAttachment,
  MapImage,
  MapNode,
  MindMapDoc,
  NodeStyle,
  TopicSpacing,
} from "../../model/types";
import { addDaysISO } from "../../taskDate";
import type { CopiedCallout } from "./calloutClipboard";
import { type OpResult, setIcons } from "./ops";

// Pure recursive Callout-Topic tree helpers (Phase 5 Batch 1 — MindManager Callout parity).
// Lives inside the lazy FlowMindMap chunk (0 bytes on first load) so callout topics and their
// subtrees (child MapNodes + nested Callouts to arbitrary depth) behave as first-class MindManager
// topics without inflating eager `findAnyNode` in `ops.ts`.

export type CalloutHost = MapNode | Callout;

export interface CalloutLoc {
  kind: "callout";
  callout: Callout;
  host: CalloutHost;
  container: Callout[];
  index: number;
}

export interface CalloutSubNodeLoc {
  kind: "callout-node";
  node: MapNode;
  /** Direct parent: either the owning Callout root or an ancestor MapNode inside its subtree. */
  parent: CalloutHost;
  container: MapNode[];
  index: number;
  /** The nearest enclosing Callout root. */
  rootCallout: Callout;
}

export type CalloutHit = CalloutLoc | CalloutSubNodeLoc;

/** Generate a fresh unique id matching `ops.ts`'s crypto/fallback scheme. */
function nextId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);
}

/** Recursively search a callout list (and each callout's children + nested callouts) for `id`. */
function locateInCalloutList(host: CalloutHost, list: Callout[], id: string): CalloutHit | null {
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c.id === id) return { kind: "callout", callout: c, host, container: list, index: i };
    if (c.children?.length) {
      const sub = locateInChildSubtree(c, c, c.children, id);
      if (sub) return sub;
    }
    if (c.callouts?.length) {
      const nested = locateInCalloutList(c, c.callouts, id);
      if (nested) return nested;
    }
  }
  return null;
}

function locateInChildSubtree(
  rootCallout: Callout,
  parent: CalloutHost,
  children: MapNode[],
  id: string,
): CalloutHit | null {
  for (let i = 0; i < children.length; i++) {
    const ch = children[i];
    if (ch.id === id) {
      return { kind: "callout-node", node: ch, parent, container: children, index: i, rootCallout };
    }
    if (ch.children.length > 0) {
      const deeper = locateInChildSubtree(rootCallout, ch, ch.children, id);
      if (deeper) return deeper;
    }
    if (ch.callouts?.length) {
      const nested = locateInCalloutList(ch, ch.callouts, id);
      if (nested) return nested;
    }
  }
  return null;
}

function walkMainNodeForCallouts(node: MapNode, id: string): CalloutHit | null {
  if (node.callouts?.length) {
    const hit = locateInCalloutList(node, node.callouts, id);
    if (hit) return hit;
  }
  for (const child of node.children) {
    const hit = walkMainNodeForCallouts(child, id);
    if (hit) return hit;
  }
  return null;
}

/** Locate any Callout or any MapNode living inside a Callout's subtree anywhere in `doc`
 *  (central tree, floating topics, nested callouts, and callout child subtrees). */
export function locateInCallouts(doc: MindMapDoc, id: string): CalloutHit | null {
  const inRoot = walkMainNodeForCallouts(doc.root, id);
  if (inRoot) return inRoot;
  for (const f of doc.floatingTopics ?? []) {
    const inFloat = walkMainNodeForCallouts(f, id);
    if (inFloat) return inFloat;
  }
  return null;
}

/** Locate a regular MapNode in the central tree or floating topics (excluding callout subtrees). */
function findMainTreeNode(doc: MindMapDoc, id: string): MapNode | null {
  const walk = (n: MapNode): MapNode | null => {
    if (n.id === id) return n;
    for (const c of n.children) {
      const hit = walk(c);
      if (hit) return hit;
    }
    return null;
  };
  const inRoot = walk(doc.root);
  if (inRoot) return inRoot;
  for (const f of doc.floatingTopics ?? []) {
    const hit = walk(f);
    if (hit) return hit;
  }
  return null;
}

/** Locate ANY host that can accept a Callout: a central/floating MapNode, a Callout itself,
 *  or a MapNode inside a Callout subtree. */
export function findAnyCalloutHost(doc: MindMapDoc, id: string): CalloutHost | null {
  const main = findMainTreeNode(doc, id);
  if (main) return main;
  const hit = locateInCallouts(doc, id);
  if (!hit) return null;
  return hit.kind === "callout" ? hit.callout : hit.node;
}

/** True when `id` refers to a Callout root OR a child node inside a Callout subtree. */
export function isInsideCallout(doc: MindMapDoc, id: string): boolean {
  return locateInCallouts(doc, id) !== null;
}

/** Project a `Callout` into a `MapNode`-shaped read view for inspectors and shared readers
 *  (without mutating the callout). */
export function calloutAsMapNode(callout: Callout): MapNode {
  return {
    id: callout.id,
    topic: callout.text,
    topicRich: callout.topicRich,
    note: callout.note,
    hyperlink: callout.hyperlink,
    hyperlinks: callout.hyperlinks,
    image: callout.image,
    icons: callout.icons,
    tags: callout.tags,
    attachments: callout.attachments,
    style: callout.style,
    collapsed: callout.collapsed,
    task: callout.task,
    callouts: callout.callouts,
    children: callout.children ?? [],
    side: callout.side,
  };
}

/** Resolve any id in the doc (central tree, floating topics, Callout roots, or Callout children)
 *  to a `MapNode` read view. */
export function findNodeOrCalloutAsMapNode(doc: MindMapDoc, id: string): MapNode | null {
  const main = findMainTreeNode(doc, id);
  if (main) return main;
  const hit = locateInCallouts(doc, id);
  if (!hit) return null;
  return hit.kind === "callout" ? calloutAsMapNode(hit.callout) : hit.node;
}

/** Collect every id in a Callout's subtree (itself + child MapNodes + nested Callouts). */
export function collectCalloutSubtreeIds(callout: Callout, out = new Set<string>()): Set<string> {
  out.add(callout.id);
  const walkNode = (n: MapNode) => {
    out.add(n.id);
    for (const c of n.children) walkNode(c);
    for (const co of n.callouts ?? []) collectCalloutSubtreeIds(co, out);
  };
  for (const ch of callout.children ?? []) walkNode(ch);
  for (const nested of callout.callouts ?? []) collectCalloutSubtreeIds(nested, out);
  return out;
}

function collectNodeSubtreeIds(node: MapNode, out = new Set<string>()): Set<string> {
  out.add(node.id);
  for (const c of node.children) collectNodeSubtreeIds(c, out);
  for (const co of node.callouts ?? []) collectCalloutSubtreeIds(co, out);
  return out;
}

/** Prune cross-links, boundaries, and summaries referencing any removed id. */
function pruneDangling(doc: MindMapDoc, removed: ReadonlySet<string>): void {
  if (doc.links) {
    doc.links = doc.links.filter((l) => !removed.has(l.from) && !removed.has(l.to));
    if (doc.links.length === 0) doc.links = undefined;
  }
  if (doc.boundaries) {
    doc.boundaries = doc.boundaries
      .map((b) => ({ ...b, nodeIds: b.nodeIds.filter((x) => !removed.has(x)) }))
      .filter((b) => b.nodeIds.length > 0);
    if (doc.boundaries.length === 0) doc.boundaries = undefined;
  }
  if (doc.summaries) {
    doc.summaries = doc.summaries
      .map((s) => ({ ...s, nodeIds: s.nodeIds.filter((x) => !removed.has(x)) }))
      .filter((s) => s.nodeIds.length > 0);
    if (doc.summaries.length === 0) doc.summaries = undefined;
  }
}

/** Compute the default staggered offset for the `index`-th callout on a host so multiple callouts
 *  stack upward and fan cleanly above the host's top edge without colliding. */
function nextCalloutOffset(existingCount: number): { dx: number; dy: number } {
  if (existingCount === 0) return { dx: 0, dy: -22 };
  const tier = Math.floor((existingCount - 1) / 2);
  const sign = existingCount % 2 === 1 ? 1 : -1;
  return { dx: sign * (54 + tier * 28), dy: -22 - existingCount * 36 };
}

/** Attach a new Callout topic onto ANY host (central topic, floating topic, Callout, or a child
 *  topic inside a Callout). Returns `{ doc, selectId: callout.id }`. */
export function addCalloutToTarget(
  doc: MindMapDoc,
  targetId: string,
  text = "Note",
  color?: string,
): OpResult {
  const next = structuredClone(doc);
  const host = findAnyCalloutHost(next, targetId);
  if (!host) return { doc };
  const list = host.callouts ?? [];
  const { dx, dy } = nextCalloutOffset(list.length);
  const callout: Callout = {
    id: nextId(),
    text,
    dx,
    dy,
    ...(color ? { color } : {}),
  };
  host.callouts = [...list, callout];
  return { doc: next, selectId: callout.id };
}

/** Clone a MapNode subtree with freshly generated IDs (preserving nested callouts). */
function cloneNodeFresh(node: MapNode): MapNode {
  const copy: MapNode = {
    ...structuredClone(node),
    id: nextId(),
    children: node.children.map(cloneNodeFresh),
  };
  if (node.callouts?.length) {
    copy.callouts = node.callouts.map(cloneCalloutFresh);
  }
  return copy;
}

/** Clone a Callout subtree with freshly generated IDs. */
function cloneCalloutFresh(c: Callout): Callout {
  const copy: Callout = {
    ...structuredClone(c),
    id: nextId(),
  };
  if (c.children?.length) copy.children = c.children.map(cloneNodeFresh);
  if (c.callouts?.length) copy.callouts = c.callouts.map(cloneCalloutFresh);
  return copy;
}

const PASTE_META_KEYS = [
  "color",
  "collapsed",
  "topicRich",
  "note",
  "hyperlink",
  "hyperlinks",
  "icons",
  "tags",
  "style",
  "task",
  "side",
] as const;

const SHARED_TOPIC_KEYS = [
  "collapsed",
  "topicRich",
  "note",
  "hyperlink",
  "hyperlinks",
  "icons",
  "tags",
  "style",
  "task",
  "side",
] as const;

function copyKeys(src: object, dst: object, keys: readonly string[]): void {
  const s = src as Record<string, unknown>;
  const d = dst as Record<string, unknown>;
  for (const key of keys) {
    const val = s[key];
    if (val !== undefined && (!Array.isArray(val) || val.length > 0)) {
      d[key] = structuredClone(val);
    }
  }
}

/** Convert a copied Callout into a fresh `MapNode` subtree (regenerating every descendant ID). */
export function calloutToMapNodeFresh(clip: CopiedCallout): MapNode {
  const node: MapNode = {
    id: nextId(),
    topic: clip.text,
    children: clip.children?.length ? clip.children.map(cloneNodeFresh) : [],
    ...(clip.callouts?.length ? { callouts: clip.callouts.map(cloneCalloutFresh) } : {}),
  };
  copyKeys(clip, node, SHARED_TOPIC_KEYS);
  return node;
}

/** Convert a `MapNode` subtree into a `CopiedCallout` payload (preserving children & metadata). */
export function mapNodeToCalloutClip(node: MapNode): CopiedCallout {
  const clip: CopiedCallout = {
    text: node.topic,
    ...(node.children.length ? { children: structuredClone(node.children) } : {}),
    ...(node.callouts?.length ? { callouts: structuredClone(node.callouts) } : {}),
  };
  copyKeys(node, clip, SHARED_TOPIC_KEYS);
  return clip;
}

/** Convert one or more copied `MapNode` branches into Callout Topics attached onto `targetId`
 *  (MindManager's `Ctrl+Shift+V` "Paste as callout"). */
export function pasteNodesAsCallouts(
  doc: MindMapDoc,
  targetId: string,
  nodes: readonly MapNode[],
): OpResult {
  if (nodes.length === 0) return { doc };
  let cur = doc;
  let selectId: string | undefined;
  for (const node of nodes) {
    const r = pasteCalloutToTarget(cur, targetId, mapNodeToCalloutClip(node));
    if (r.doc !== cur) {
      cur = r.doc;
      if (!selectId) selectId = r.selectId;
    }
  }
  return cur === doc ? { doc } : { doc: cur, selectId };
}

/** Locate a main-tree or floating `MapNode` along with its owning sibling array + index. */
function locateMainSibling(
  doc: MindMapDoc,
  id: string,
): { node: MapNode; container: MapNode[] | null; index: number; isRootChild: boolean } | null {
  if (doc.root.id === id) return { node: doc.root, container: null, index: -1, isRootChild: false };
  const walk = (
    parent: MapNode,
    isRoot: boolean,
  ): { node: MapNode; container: MapNode[]; index: number; isRootChild: boolean } | null => {
    for (let i = 0; i < parent.children.length; i++) {
      const ch = parent.children[i];
      if (ch.id === id)
        return { node: ch, container: parent.children, index: i, isRootChild: isRoot };
      const deep = walk(ch, false);
      if (deep) return deep;
    }
    return null;
  };
  const inMain = walk(doc.root, true);
  if (inMain) return inMain;
  const floats = doc.floatingTopics ?? [];
  for (let i = 0; i < floats.length; i++) {
    if (floats[i].id === id) {
      return { node: floats[i], container: floats, index: i, isRootChild: false };
    }
    const deep = walk(floats[i], false);
    if (deep) return deep;
  }
  return null;
}

/** Insert copied `MapNode`(s) directly after `targetId` at the same sibling level
 *  (MindManager's `Ctrl+Alt+V` "Paste as next topic"). Works on central topics, floating topics,
 *  callout children, and callout roots (inserts next sibling callout on the same host). On the
 *  central root (which has no siblings), appends as children instead. */
export function pasteSubtreeAsNextSibling(
  doc: MindMapDoc,
  targetId: string,
  nodes: readonly MapNode[],
): OpResult {
  if (nodes.length === 0) return { doc };
  const next = structuredClone(doc);
  const mainLoc = locateMainSibling(next, targetId);
  if (mainLoc) {
    const clones = nodes.map(cloneNodeFresh);
    if (!mainLoc.container) {
      next.root.children.push(...clones);
      next.root.collapsed = false;
      return { doc: next, selectId: clones[0].id };
    }
    if (mainLoc.isRootChild && mainLoc.node.side) {
      for (const c of clones) c.side = mainLoc.node.side;
    }
    mainLoc.container.splice(mainLoc.index + 1, 0, ...clones);
    return { doc: next, selectId: clones[0].id };
  }
  const hit = locateInCallouts(next, targetId);
  if (!hit) return { doc };
  if (hit.kind === "callout") {
    let cur = doc;
    let selectId: string | undefined;
    for (const n of nodes) {
      const r = pasteCalloutToTarget(cur, hit.host.id, mapNodeToCalloutClip(n));
      if (r.doc !== cur) {
        cur = r.doc;
        if (!selectId) selectId = r.selectId;
      }
    }
    return cur === doc ? { doc } : { doc: cur, selectId };
  }
  const clones = nodes.map(cloneNodeFresh);
  hit.container.splice(hit.index + 1, 0, ...clones);
  return { doc: next, selectId: clones[0].id };
}

/** Paste a copied Callout directly after `targetId` at the same sibling level
 *  (MindManager's `Ctrl+Alt+V` "Paste as next topic"): on a Callout root, attaches another sibling
 *  Callout on the same host; on any topic or Callout child, converts it into a sibling `MapNode`. */
export function pasteCalloutAsNextSibling(
  doc: MindMapDoc,
  targetId: string,
  clip: CopiedCallout,
): OpResult {
  const hit = locateInCallouts(doc, targetId);
  if (hit?.kind === "callout") {
    return pasteCalloutToTarget(doc, hit.host.id, clip);
  }
  return pasteSubtreeAsNextSibling(doc, targetId, [calloutToMapNodeFresh(clip)]);
}

/** Paste a copied/cut Callout (including any child subtopics & nested callouts, with fresh IDs)
 *  onto ANY target topic or Callout. */
export function pasteCalloutToTarget(
  doc: MindMapDoc,
  targetId: string,
  clip: CopiedCallout,
): OpResult {
  const next = structuredClone(doc);
  const host = findAnyCalloutHost(next, targetId);
  if (!host) return { doc };
  const list = host.callouts ?? [];
  const { dx, dy } = nextCalloutOffset(list.length);
  const pasted: Callout = {
    id: nextId(),
    text: clip.text,
    dx,
    dy,
    ...(clip.children?.length ? { children: clip.children.map(cloneNodeFresh) } : {}),
    ...(clip.callouts?.length ? { callouts: clip.callouts.map(cloneCalloutFresh) } : {}),
  };
  copyKeys(clip, pasted, PASTE_META_KEYS);
  host.callouts = [...list, pasted];
  return { doc: next, selectId: pasted.id };
}

/** Add a child subtopic (`MapNode`) to a Callout root or to a MapNode inside a Callout subtree. */
export function addChildInCallout(doc: MindMapDoc, id: string, topic = ""): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, id);
  if (!hit) return { doc };
  const child: MapNode = { id: nextId(), topic, children: [] };
  if (hit.kind === "callout") {
    hit.callout.children = [...(hit.callout.children ?? []), child];
    hit.callout.collapsed = false;
  } else {
    hit.node.children.push(child);
    hit.node.collapsed = false;
  }
  return { doc: next, selectId: child.id };
}

/** Graft one or more copied/parsed `MapNode` subtrees (with freshly regenerated IDs, including
 *  nested children and callouts) under a Callout root or a child subtopic inside a Callout. */
export function addSubtreeInCallout(
  doc: MindMapDoc,
  parentId: string,
  nodes: readonly MapNode[],
): OpResult {
  if (nodes.length === 0) return { doc };
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, parentId);
  if (!hit) return { doc };
  const clones = nodes.map(cloneNodeFresh);
  if (hit.kind === "callout") {
    hit.callout.children = [...(hit.callout.children ?? []), ...clones];
    hit.callout.collapsed = false;
  } else {
    hit.node.children.push(...clones);
    hit.node.collapsed = false;
  }
  return { doc: next, selectId: clones[0].id };
}

/** Duplicate a Callout root (as another staggered Callout on the same host) or a Callout child
 *  subtopic (as an adjacent sibling in the same container), with fresh IDs throughout. */
export function duplicateInCallout(doc: MindMapDoc, id: string): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, id);
  if (!hit) return { doc };
  if (hit.kind === "callout") {
    const { dx, dy } = nextCalloutOffset(hit.container.length);
    const copy = cloneCalloutFresh(hit.callout);
    copy.dx = dx;
    copy.dy = dy;
    hit.container.splice(hit.index + 1, 0, copy);
    return { doc: next, selectId: copy.id };
  }
  const copy = cloneNodeFresh(hit.node);
  hit.container.splice(hit.index + 1, 0, copy);
  return { doc: next, selectId: copy.id };
}

/** Add a sibling for a Callout root (another Callout on the same host) or a Callout child subtopic
 *  (a sibling MapNode in the same children list). */
export function addSiblingInCallout(
  doc: MindMapDoc,
  id: string,
  topic = "",
  before = false,
): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, id);
  if (!hit) return { doc };
  if (hit.kind === "callout") {
    const { dx, dy } = nextCalloutOffset(hit.container.length);
    const sib: Callout = {
      id: nextId(),
      text: topic,
      dx,
      dy,
      ...(hit.callout.color ? { color: hit.callout.color } : {}),
    };
    hit.container.splice(before ? hit.index : hit.index + 1, 0, sib);
    return { doc: next, selectId: sib.id };
  }
  const sib: MapNode = { id: nextId(), topic, children: [] };
  hit.container.splice(before ? hit.index : hit.index + 1, 0, sib);
  return { doc: next, selectId: sib.id };
}

/** Insert a parent topic directly above a Callout's child subtopic (`callout-node`). No-op on a
 *  Callout root itself (its anchor is its host topic). */
export function insertParentInCallout(doc: MindMapDoc, id: string, topic = ""): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, id);
  if (!hit || hit.kind !== "callout-node") return { doc };
  const wrapped: MapNode = { id: nextId(), topic, children: [hit.node] };
  hit.container[hit.index] = wrapped;
  return { doc: next, selectId: wrapped.id };
}

/** Rename a Callout root (`text` + optional `topicRich`) or a Callout child subtopic (`topic`). */
export function renameInCallout(
  doc: MindMapDoc,
  id: string,
  text: string,
  topicRich?: string,
): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, id);
  if (!hit) return { doc };
  if (hit.kind === "callout") {
    hit.callout.text = text;
    hit.callout.topicRich = topicRich || undefined;
  } else {
    hit.node.topic = text;
    hit.node.topicRich = topicRich || undefined;
  }
  return { doc: next };
}

/** Remove a Callout root (and its entire subtree) or a Callout child subtopic, pruning dangling
 *  relationships/boundaries/summaries and returning focus to a sensible neighbour or host. */
export function removeInCallout(doc: MindMapDoc, id: string): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, id);
  if (!hit) return { doc };
  if (hit.kind === "callout") {
    const removed = collectCalloutSubtreeIds(hit.callout);
    hit.container.splice(hit.index, 1);
    if (hit.container.length === 0) hit.host.callouts = undefined;
    pruneDangling(next, removed);
    const selectId =
      hit.container[hit.index]?.id ?? hit.container[hit.index - 1]?.id ?? hit.host.id;
    return { doc: next, selectId };
  }
  const removed = collectNodeSubtreeIds(hit.node);
  hit.container.splice(hit.index, 1);
  if (hit.parent === hit.rootCallout && hit.container.length === 0) {
    hit.rootCallout.children = undefined;
    hit.rootCallout.collapsed = undefined;
  }
  pruneDangling(next, removed);
  const selectId =
    hit.container[hit.index]?.id ?? hit.container[hit.index - 1]?.id ?? hit.parent.id;
  return { doc: next, selectId };
}

/** Toggle collapsed state on a Callout root or any child subtopic inside a Callout. */
export function toggleCollapseInCallout(doc: MindMapDoc, id: string): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, id);
  if (!hit) return { doc };
  if (hit.kind === "callout") {
    if (!hit.callout.children?.length) return { doc };
    hit.callout.collapsed = !hit.callout.collapsed;
  } else {
    if (hit.node.children.length === 0) return { doc };
    hit.node.collapsed = !hit.node.collapsed;
  }
  return { doc: next };
}

/** Move a Callout root by updating its `(dx, dy)` offset relative to its host's top-centre. */
export function moveCalloutById(
  doc: MindMapDoc,
  calloutId: string,
  dx: number,
  dy: number,
): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, calloutId);
  if (!hit || hit.kind !== "callout") return { doc };
  if (hit.callout.dx === dx && hit.callout.dy === dy) return { doc };
  hit.callout.dx = dx;
  hit.callout.dy = dy;
  return { doc: next };
}

/** Change (or clear with "") the accent colour of a Callout root anywhere in the doc. */
export function setCalloutColorById(doc: MindMapDoc, calloutId: string, color: string): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, calloutId);
  if (!hit || hit.kind !== "callout") return { doc };
  hit.callout.color = color || undefined;
  return { doc: next };
}

/** Reparent a Callout root (carrying its full subtree) onto a different host topic or Callout.
 *  Guards against cycles (dropping onto self or own descendant) and resets offset cleanly. */
export function reparentCalloutHost(
  doc: MindMapDoc,
  calloutId: string,
  newHostId: string,
  offset?: { dx: number; dy: number },
): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, calloutId);
  if (!hit || hit.kind !== "callout") return { doc };
  if (hit.host.id === newHostId) return { doc };
  const subtreeIds = collectCalloutSubtreeIds(hit.callout);
  if (subtreeIds.has(newHostId)) return { doc };
  const newHost = findAnyCalloutHost(next, newHostId);
  if (!newHost) return { doc };
  const [moved] = hit.container.splice(hit.index, 1);
  if (hit.container.length === 0) hit.host.callouts = undefined;
  const destList = newHost.callouts ?? [];
  const pos = offset ?? nextCalloutOffset(destList.length);
  moved.dx = pos.dx;
  moved.dy = pos.dy;
  newHost.callouts = [...destList, moved];
  return { doc: next, selectId: moved.id };
}

/** Apply an arbitrary metadata mutator (notes, hyperlink, icons, tags, style, task) to a Callout
 *  root OR a MapNode inside a Callout subtree. */
export function mutateCalloutTarget(
  doc: MindMapDoc,
  id: string,
  mutate: (target: CalloutHost) => boolean | undefined,
): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, id);
  if (!hit) return { doc };
  const target: CalloutHost = hit.kind === "callout" ? hit.callout : hit.node;
  const changed = mutate(target);
  return changed === false ? { doc } : { doc: next };
}

/** Reorder a Callout child subtopic up/down among its siblings, or reorder Callouts on a host. */
export function moveSiblingInCallout(doc: MindMapDoc, id: string, dir: "up" | "down"): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, id);
  if (!hit) return { doc };
  const list = hit.container;
  const j = dir === "up" ? hit.index - 1 : hit.index + 1;
  if (j < 0 || j >= list.length) return { doc };
  [list[hit.index], list[j]] = [list[j], list[hit.index]];
  return { doc: next, selectId: id };
}

/** Indent a Callout child subtopic under its previous sibling. */
export function indentInCallout(doc: MindMapDoc, id: string): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, id);
  if (!hit || hit.kind !== "callout-node" || hit.index === 0) return { doc };
  const prev = hit.container[hit.index - 1];
  hit.container.splice(hit.index, 1);
  prev.children.push(hit.node);
  prev.collapsed = false;
  return { doc: next, selectId: hit.node.id };
}

/** Outdent a deep Callout child subtopic up to be a sibling of its parent (stops at direct
 *  children of the Callout root). */
export function outdentInCallout(doc: MindMapDoc, id: string): OpResult {
  const next = structuredClone(doc);
  const hit = locateInCallouts(next, id);
  if (!hit || hit.kind !== "callout-node" || hit.parent === hit.rootCallout) return { doc };
  const parentHit = locateInCallouts(next, hit.parent.id);
  if (!parentHit || parentHit.kind !== "callout-node") return { doc };
  hit.container.splice(hit.index, 1);
  parentHit.container.splice(parentHit.index + 1, 0, hit.node);
  return { doc: next, selectId: hit.node.id };
}

/** Walk every Callout in `doc` recursively (central tree, floating topics, callout children,
 *  and nested callouts), invoking `visit(hostId, callout)`. */
export function walkAllCallouts(
  doc: MindMapDoc,
  visit: (hostId: string, callout: Callout) => void,
  visibleOnly = false,
): void {
  const walkCallout = (hostId: string, c: Callout) => {
    visit(hostId, c);
    if (!visibleOnly || !c.collapsed) {
      for (const ch of c.children ?? []) walkNode(ch);
    }
    for (const nested of c.callouts ?? []) walkCallout(c.id, nested);
  };
  const walkNode = (n: MapNode) => {
    for (const c of n.callouts ?? []) walkCallout(n.id, c);
    if (!visibleOnly || !n.collapsed) {
      for (const ch of n.children) walkNode(ch);
    }
  };
  walkNode(doc.root);
  for (const f of doc.floatingTopics ?? []) walkNode(f);
}

/** Add a relationship between ANY two distinct nodes in `doc` (central topics, floating topics,
 *  Callout roots, or Callout child subtopics). No-op on self-link, missing endpoint, or duplicate. */
export function addLinkAny(doc: MindMapDoc, from: string, to: string, label?: string): OpResult {
  if (from === to) return { doc };
  if (!findNodeOrCalloutAsMapNode(doc, from) || !findNodeOrCalloutAsMapNode(doc, to)) {
    return { doc };
  }
  if ((doc.links ?? []).some((l) => l.from === from && l.to === to)) return { doc };
  const next = structuredClone(doc);
  next.links = [...(next.links ?? []), { id: nextId(), from, to, ...(label ? { label } : {}) }];
  return { doc: next };
}

/** Reverse a relationship's endpoints (`from` ↔ `to`), swapping explicit Bezier handles (`c1` ↔ `c2`)
 *  or negating any symmetric `curve` bow so the arc stays on the exact same visual side of the chord. */
export function reverseLink(doc: MindMapDoc, id: string): OpResult {
  if (!(doc.links ?? []).some((l) => l.id === id)) return { doc };
  const next = structuredClone(doc);
  next.links = (next.links ?? []).map((l) => {
    if (l.id !== id) return l;
    const swapped = { ...l, from: l.to, to: l.from };
    if (l.c1 || l.c2) {
      swapped.c1 = l.c2 ? { ...l.c2 } : undefined;
      swapped.c2 = l.c1 ? { ...l.c1 } : undefined;
    } else if (typeof swapped.curve === "number" && swapped.curve !== 0) {
      swapped.curve = -swapped.curve;
    }
    return Object.fromEntries(
      Object.entries(swapped).filter(([, v]) => v !== undefined),
    ) as unknown as CrossLink;
  });
  return { doc: next };
}

/** Set independent cubic-Bezier control-handle offsets (relative to source/target anchors, px).
 *  Replaces any legacy symmetric `curve` bow with explicit MindManager-style dual handles. */
export function setLinkHandles(
  doc: MindMapDoc,
  id: string,
  c1: { x: number; y: number },
  c2: { x: number; y: number },
): OpResult {
  if (!(doc.links ?? []).some((l) => l.id === id)) return { doc };
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const next = structuredClone(doc);
  next.links = (next.links ?? []).map((l) => {
    if (l.id !== id) return l;
    const { curve: _dropCurve, ...rest } = l;
    return {
      ...rest,
      c1: { x: round1(c1.x), y: round1(c1.y) },
      c2: { x: round1(c2.x), y: round1(c2.y) },
    };
  });
  return { doc: next };
}

/** Collect every node id in a list of MapNode subtrees. */
export function collectSubtreeIds(nodes: readonly MapNode[]): string[] {
  const out: string[] = [];
  const walk = (n: MapNode) => {
    out.push(n.id);
    for (const c of n.children) walk(c);
  };
  for (const n of nodes) walk(n);
  return out;
}

/** MindManager subtree-boundary growth: when new child node(s) are inserted under `parentId`,
 *  automatically expand any boundary that already encloses `parentId` and all of its prior
 *  children so the boundary stays wrapped around the full branch. */
export function expandBoundariesForNewChildren(
  prevDoc: MindMapDoc,
  res: OpResult,
  parentId: string,
  addedIds: readonly string[],
): OpResult {
  if (res.doc === prevDoc || !res.doc.boundaries?.length || addedIds.length === 0) return res;
  const prevParent = findNodeOrCalloutAsMapNode(prevDoc, parentId);
  if (!prevParent) return res;
  const priorChildIds = prevParent.children.map((c) => c.id);
  let changed = false;
  const nextBoundaries = res.doc.boundaries.map((b) => {
    const set = new Set(b.nodeIds);
    if (!set.has(parentId)) return b;
    if (!priorChildIds.every((cid) => set.has(cid))) return b;
    const toAdd = addedIds.filter((id) => !set.has(id));
    if (toAdd.length === 0) return b;
    changed = true;
    return { ...b, nodeIds: [...b.nodeIds, ...toAdd] };
  });
  return changed ? { ...res, doc: { ...res.doc, boundaries: nextBoundaries } } : res;
}

/** Add a labelled summary bracket around an arbitrary selection of topics (multi-select
 *  "Summarize selection" gesture, mirroring `groupNodes` for boundaries). Deduplicates IDs and
 *  keeps only nodes that exist in the document (central tree, floating topics, or callouts). */
export function groupSummaryNodes(doc: MindMapDoc, ids: Iterable<string>): OpResult {
  const unique = [...new Set(ids)].filter((id) => Boolean(findNodeOrCalloutAsMapNode(doc, id)));
  if (unique.length === 0) return { doc };
  const next = structuredClone(doc);
  next.summaries = [...(next.summaries ?? []), { id: nextId(), nodeIds: unique, label: "Summary" }];
  return { doc: next };
}

/** MindManager subtree-summary growth: when new child node(s) are inserted under `parentId`,
 *  automatically expand any summary that already covers `parentId` and all of its prior
 *  children so the summary bracket stays spanning the full branch. */
export function expandSummariesForNewChildren(
  prevDoc: MindMapDoc,
  res: OpResult,
  parentId: string,
  addedIds: readonly string[],
): OpResult {
  if (res.doc === prevDoc || !res.doc.summaries?.length || addedIds.length === 0) return res;
  const prevParent = findNodeOrCalloutAsMapNode(prevDoc, parentId);
  if (!prevParent) return res;
  const priorChildIds = prevParent.children.map((c) => c.id);
  let changed = false;
  const nextSummaries = res.doc.summaries.map((s) => {
    const set = new Set(s.nodeIds);
    if (!set.has(parentId)) return s;
    if (!priorChildIds.every((cid) => set.has(cid))) return s;
    const toAdd = addedIds.filter((id) => !set.has(id));
    if (toAdd.length === 0) return s;
    changed = true;
    return { ...s, nodeIds: [...s.nodeIds, ...toAdd] };
  });
  return changed ? { ...res, doc: { ...res.doc, summaries: nextSummaries } } : res;
}

/** Add a floating topic pinned at explicit flow-space coordinates `{ x, y }` (e.g. double-clicking
 *  or right-clicking empty canvas — MindManager's click-anywhere floating topic creation). */
export function addFloatingTopicAt(
  doc: MindMapDoc,
  topic: string,
  pos: { x: number; y: number },
  hyperlink?: string,
): OpResult {
  const next = structuredClone(doc);
  const node: MapNode = {
    id: nextId(),
    topic,
    children: [],
    pos: { x: Math.round(pos.x), y: Math.round(pos.y) },
    ...(hyperlink ? { hyperlink } : {}),
  };
  next.floatingTopics = [...(next.floatingTopics ?? []), node];
  return { doc: next, selectId: node.id };
}

/** Detach a central-tree branch into a floating topic pinned at an explicit drop position `{ x, y }`
 *  (so Shift+dragging a branch onto empty space lands right where the user released it). */
export function detachBranchAt(
  doc: MindMapDoc,
  id: string,
  pos: { x: number; y: number },
  detachFn: (d: MindMapDoc, nodeId: string) => OpResult,
): OpResult {
  const res = detachFn(doc, id);
  if (res.doc === doc) return res;
  const next = structuredClone(res.doc);
  const target = (next.floatingTopics ?? []).find((f) => f.id === id);
  if (target) target.pos = { x: Math.round(pos.x), y: Math.round(pos.y) };
  return { ...res, doc: next };
}

/** Clear a floating topic's explicit free position so auto-layout stacks it neatly below the map. */
export function clearFloatingPos(doc: MindMapDoc, id: string): OpResult {
  if (!(doc.floatingTopics ?? []).some((f) => f.id === id && f.pos !== undefined)) return { doc };
  const next = structuredClone(doc);
  next.floatingTopics = (next.floatingTopics ?? []).map((f) => {
    if (f.id !== id) return f;
    const { pos: _drop, ...rest } = f;
    return rest;
  });
  return { doc: next };
}

/** Flip a floating topic's subtree growth direction between right and left. */
export function toggleFloatingSide(doc: MindMapDoc, id: string): OpResult {
  if (!(doc.floatingTopics ?? []).some((f) => f.id === id)) return { doc };
  const next = structuredClone(doc);
  next.floatingTopics = (next.floatingTopics ?? []).map((f) =>
    f.id === id ? { ...f, side: f.side === "left" ? "right" : "left" } : f,
  );
  return { doc: next };
}

export interface HitNodeRect {
  id: string;
  position: { x: number; y: number };
  measured?: { width?: number; height?: number } | null;
  initialWidth?: number;
  initialHeight?: number;
}

/** Find the first non-excluded node whose rendered bounding box directly contains `(cx, cy)`.
 *  Shared by Callout and Floating Topic drags so neither gets hijacked by the tree proximity halo. */
export function findDirectHitNode<T extends HitNodeRect>(
  nodes: readonly T[],
  cx: number,
  cy: number,
  excluded: ReadonlySet<string>,
): T | undefined {
  return nodes.find((n) => {
    if (excluded.has(n.id)) return false;
    const w = n.measured?.width ?? n.initialWidth ?? 0;
    const h = n.measured?.height ?? n.initialHeight ?? 0;
    return (
      cx >= n.position.x && cx <= n.position.x + w && cy >= n.position.y && cy <= n.position.y + h
    );
  });
}

export interface NodePosChangeLike {
  type: string;
  id?: string;
  dragging?: boolean;
  position?: { x: number; y: number };
}

/** Tree-mode `onNodesChange` filter: suppresses React Flow drag position updates for central-tree
 *  nodes (which use the ghost-chip preview) while allowing top-level floating topics — and their
 *  visible child subtrees — to move live 1:1 under the cursor during a drag. */
export function filterTreePositionChanges<C extends NodePosChangeLike>(
  changes: readonly C[],
  floatingRoots: readonly MapNode[],
  liveNodes: readonly HitNodeRect[],
): C[] {
  const floatingById = new Map(floatingRoots.map((f) => [f.id, f]));
  const liveById = floatingById.size > 0 ? new Map(liveNodes.map((n) => [n.id, n])) : null;
  const out: C[] = [];
  for (const c of changes) {
    if (c.type !== "position") {
      out.push(c);
      continue;
    }
    const fRoot = c.id ? floatingById.get(c.id) : undefined;
    if (!fRoot) continue;
    out.push(c);
    if (c.position && fRoot.children.length > 0 && liveById) {
      const prev = liveById.get(fRoot.id);
      if (prev) {
        const dx = c.position.x - prev.position.x;
        const dy = c.position.y - prev.position.y;
        if (dx !== 0 || dy !== 0) {
          for (const sid of collectSubtreeIds(fRoot.children)) {
            const sn = liveById.get(sid);
            if (sn) {
              out.push({
                id: sid,
                type: "position",
                dragging: c.dragging,
                position: { x: sn.position.x + dx, y: sn.position.y + dy },
              } as C);
            }
          }
        }
      }
    }
  }
  return out;
}

/** Snapshot of a topic's visual formatting for Format Painter / Copy-Paste Format / Level apply. */
export interface CopiedFormat {
  style?: NodeStyle;
  branchColor?: string;
  lineDash?: "solid" | "dashed" | "dotted";
}

/** Extract a topic's (or callout's) copyable visual format. Returns null if `id` is missing. */
export function extractNodeFormat(doc: MindMapDoc, id: string): CopiedFormat | null {
  const node = findNodeOrCalloutAsMapNode(doc, id);
  if (!node) return null;
  return {
    ...(node.style && Object.keys(node.style).length > 0
      ? { style: structuredClone(node.style) }
      : {}),
    ...(node.branchColor ? { branchColor: node.branchColor } : {}),
    ...(node.lineDash ? { lineDash: node.lineDash } : {}),
  };
}

function writeFormatToTarget(
  tgt: { style?: NodeStyle; branchColor?: string; lineDash?: "solid" | "dashed" | "dotted" },
  fmt: CopiedFormat,
  includeBranchColor: boolean,
): void {
  tgt.style =
    fmt.style && Object.keys(fmt.style).length > 0 ? structuredClone(fmt.style) : undefined;
  if (includeBranchColor) {
    tgt.branchColor = fmt.branchColor || undefined;
  }
  tgt.lineDash = fmt.lineDash || undefined;
}

/** Apply a copied visual format onto one or more target topics (central tree, floating topics, or
 *  callout nodes) in a single atomic Undo step. */
export function applyCopiedFormat(
  doc: MindMapDoc,
  targetIds: readonly string[],
  fmt: CopiedFormat,
  includeBranchColor = true,
): OpResult {
  const unique = [...new Set(targetIds)];
  if (unique.length === 0) return { doc };
  const targetSet = new Set(unique);
  const next = structuredClone(doc);
  let touched = false;
  const visitCallout = (c: Callout) => {
    if (targetSet.has(c.id)) {
      writeFormatToTarget(c, fmt, false);
      touched = true;
    }
    for (const ch of c.children ?? []) visitNode(ch);
    for (const nc of c.callouts ?? []) visitCallout(nc);
  };
  const visitNode = (n: MapNode) => {
    if (targetSet.has(n.id)) {
      writeFormatToTarget(n, fmt, includeBranchColor);
      touched = true;
    }
    for (const ch of n.children) visitNode(ch);
    for (const c of n.callouts ?? []) visitCallout(c);
  };
  visitNode(next.root);
  for (const f of next.floatingTopics ?? []) visitNode(f);
  return touched ? { doc: next } : { doc };
}

/** MindManager "Apply style to same level": copy `sourceId`'s node style & lineDash to every other
 *  topic at the exact same hierarchy depth (preserving each branch's distinct palette colour). */
export function applyFormatToSameLevel(doc: MindMapDoc, sourceId: string): OpResult {
  const fmt = extractNodeFormat(doc, sourceId);
  if (!fmt) return { doc };
  let sourceDepth = -1;
  const findDepth = (n: MapNode, depth: number): boolean => {
    if (n.id === sourceId) {
      sourceDepth = depth;
      return true;
    }
    return n.children.some((c) => findDepth(c, depth + 1));
  };
  if (!findDepth(doc.root, 0)) {
    for (const f of doc.floatingTopics ?? []) {
      if (findDepth(f, 1)) break;
    }
  }
  if (sourceDepth < 0) return { doc };
  const peerIds: string[] = [];
  const collectAtDepth = (n: MapNode, depth: number) => {
    if (depth === sourceDepth) peerIds.push(n.id);
    if (depth < sourceDepth) {
      for (const c of n.children) collectAtDepth(c, depth + 1);
    }
  };
  collectAtDepth(doc.root, 0);
  for (const f of doc.floatingTopics ?? []) collectAtDepth(f, 1);
  const targets = peerIds.filter((id) => id !== sourceId);
  if (targets.length === 0) return { doc };
  return applyCopiedFormat(doc, targets, fmt, false);
}

/** MindManager "Apply style to branch": copy `sourceId`'s node style & lineDash to all of its
 *  descendants in a single Undo step. */
export function applyFormatToBranch(doc: MindMapDoc, sourceId: string): OpResult {
  const source = findNodeOrCalloutAsMapNode(doc, sourceId);
  const fmt = extractNodeFormat(doc, sourceId);
  if (!source || !fmt || source.children.length === 0) return { doc };
  const descIds = collectSubtreeIds(source.children);
  return applyCopiedFormat(doc, descIds, fmt, false);
}

/** Set map-wide topic spacing density ("compact" | "normal" | "spacious"). "normal" clears the override. */
export function setTopicSpacing(doc: MindMapDoc, spacing: TopicSpacing): OpResult {
  const nextVal = spacing === "normal" ? undefined : spacing;
  if (doc.meta?.topicSpacing === nextVal) return { doc };
  const next = structuredClone(doc);
  next.meta = { ...(next.meta ?? {}), topicSpacing: nextVal };
  return { doc: next };
}

// ---------------------------------------------------------------------------
// Topic image sizing, resizing & placement helpers (Phase 7 Batch 1)
// ---------------------------------------------------------------------------

export const IMAGE_MIN_PX = 32;
export const IMAGE_MAX_PX = 800;

/** Clamp stored image display dimensions to [IMAGE_MIN_PX..IMAGE_MAX_PX] while preserving aspect ratio. */
export function clampImageSize(width?: number, height?: number): { width: number; height: number } {
  let w = Number.isFinite(width) && (width ?? 0) > 0 ? Math.round(width as number) : 120;
  let h = Number.isFinite(height) && (height ?? 0) > 0 ? Math.round(height as number) : 120;
  if (w > IMAGE_MAX_PX) {
    h = Math.max(16, Math.round(h * (IMAGE_MAX_PX / w)));
    w = IMAGE_MAX_PX;
  }
  if (h > IMAGE_MAX_PX) {
    w = Math.max(16, Math.round(w * (IMAGE_MAX_PX / h)));
    h = IMAGE_MAX_PX;
  }
  return {
    width: Math.max(IMAGE_MIN_PX, w),
    height: Math.max(16, h),
  };
}

/** Proportionally scale `image` to a target width, clamped cleanly inside [IMAGE_MIN_PX..IMAGE_MAX_PX]. */
export function scaleImageToWidth(image: MapImage, targetWidth: number): MapImage {
  const cur = clampImageSize(image.width, image.height);
  const ratio = cur.height / cur.width;
  let w = Math.min(IMAGE_MAX_PX, Math.max(IMAGE_MIN_PX, Math.round(targetWidth)));
  let h = Math.max(16, Math.round(w * ratio));
  if (h > IMAGE_MAX_PX) {
    h = IMAGE_MAX_PX;
    w = Math.max(IMAGE_MIN_PX, Math.round(h / ratio));
  }
  return { ...image, width: w, height: h };
}

/** Set or remove a topic image on ANY node (main tree, floating subtree, or Callout topic). */
export function setImageAny(doc: MindMapDoc, id: string, image: MapImage | undefined): OpResult {
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => {
      t.image = image;
      return true;
    });
  }
  const next = structuredClone(doc);
  const find = (n: MapNode): MapNode | null => {
    if (n.id === id) return n;
    for (const c of n.children) {
      const hit = find(c);
      if (hit) return hit;
    }
    return null;
  };
  const node =
    find(next.root) ?? (next.floatingTopics ?? []).map(find).find((x) => x !== null) ?? null;
  if (!node) return { doc };
  node.image = image;
  return { doc: next };
}

/** Resize an existing topic image (works on main, floating, and Callout topics). */
export function resizeImageAny(
  doc: MindMapDoc,
  id: string,
  width: number,
  height: number,
): OpResult {
  const clamped = clampImageSize(width, height);
  const applyResize = (cur?: MapImage): MapImage | undefined =>
    cur ? { ...cur, width: clamped.width, height: clamped.height } : undefined;
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => {
      if (!t.image || (t.image.width === clamped.width && t.image.height === clamped.height)) {
        return false;
      }
      t.image = applyResize(t.image);
      return true;
    });
  }
  const next = structuredClone(doc);
  const find = (n: MapNode): MapNode | null => {
    if (n.id === id) return n;
    for (const c of n.children) {
      const hit = find(c);
      if (hit) return hit;
    }
    return null;
  };
  const node =
    find(next.root) ?? (next.floatingTopics ?? []).map(find).find((x) => x !== null) ?? null;
  if (!node?.image) return { doc };
  if (node.image.width === clamped.width && node.image.height === clamped.height) return { doc };
  node.image = applyResize(node.image);
  return { doc: next };
}

/** Set an existing topic image's placement relative to the text ("top" clears the override). */
export function setImagePositionAny(
  doc: MindMapDoc,
  id: string,
  position: ImagePosition,
): OpResult {
  const nextPos = position === "top" ? undefined : position;
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => {
      if (!t.image || t.image.position === nextPos) return false;
      t.image = { ...t.image, position: nextPos };
      return true;
    });
  }
  const next = structuredClone(doc);
  const find = (n: MapNode): MapNode | null => {
    if (n.id === id) return n;
    for (const c of n.children) {
      const hit = find(c);
      if (hit) return hit;
    }
    return null;
  };
  const node =
    find(next.root) ?? (next.floatingTopics ?? []).map(find).find((x) => x !== null) ?? null;
  if (!node?.image || node.image.position === nextPos) return { doc };
  node.image = { ...node.image, position: nextPos };
  return { doc: next };
}

// ---------------------------------------------------------------------------
// Attachment & additional-hyperlink helpers across main, floating & Callouts (Phase 7 Batch 2)
// ---------------------------------------------------------------------------

function findMapNodeAny(doc: MindMapDoc, id: string): MapNode | null {
  const walk = (n: MapNode): MapNode | null => {
    if (n.id === id) return n;
    for (const c of n.children) {
      const hit = walk(c);
      if (hit) return hit;
    }
    return null;
  };
  return walk(doc.root) ?? (doc.floatingTopics ?? []).map(walk).find((x) => x !== null) ?? null;
}

/** Add an inline file attachment to ANY node (main tree, floating subtree, or Callout topic). */
export function addAttachmentAny(doc: MindMapDoc, id: string, attachment: MapAttachment): OpResult {
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => {
      t.attachments = [...(t.attachments ?? []), attachment];
      return true;
    });
  }
  const next = structuredClone(doc);
  const node = findMapNodeAny(next, id);
  if (!node) return { doc };
  node.attachments = [...(node.attachments ?? []), attachment];
  return { doc: next };
}

/** Remove an attachment by index from ANY node (main tree, floating subtree, or Callout topic). */
export function removeAttachmentAny(doc: MindMapDoc, id: string, index: number): OpResult {
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => {
      const cur = t.attachments ?? [];
      if (index < 0 || index >= cur.length) return false;
      const kept = cur.filter((_, i) => i !== index);
      t.attachments = kept.length > 0 ? kept : undefined;
      return true;
    });
  }
  const next = structuredClone(doc);
  const node = findMapNodeAny(next, id);
  const cur = node?.attachments ?? [];
  if (!node || index < 0 || index >= cur.length) return { doc };
  const kept = cur.filter((_, i) => i !== index);
  node.attachments = kept.length > 0 ? kept : undefined;
  return { doc: next };
}

/** Append a safe additional hyperlink to ANY node (main, floating, or Callout topic). */
export function addHyperlinkAny(doc: MindMapDoc, id: string, url: string): OpResult {
  const clean = url.trim();
  if (!clean || isDangerousUrl(clean)) return { doc };
  const append = (t: { hyperlink?: string; hyperlinks?: string[] }): boolean => {
    if (t.hyperlink === clean || (t.hyperlinks ?? []).includes(clean)) return false;
    t.hyperlinks = [...(t.hyperlinks ?? []), clean];
    return true;
  };
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => append(t));
  }
  const next = structuredClone(doc);
  const node = findMapNodeAny(next, id);
  if (!node || !append(node)) return { doc };
  return { doc: next };
}

/** Remove an additional hyperlink by index from ANY node (main, floating, or Callout topic). */
export function removeHyperlinkAny(doc: MindMapDoc, id: string, index: number): OpResult {
  const strip = (t: { hyperlinks?: string[] }): boolean => {
    const cur = t.hyperlinks ?? [];
    if (index < 0 || index >= cur.length) return false;
    const kept = cur.filter((_, i) => i !== index);
    t.hyperlinks = kept.length > 0 ? kept : undefined;
    return true;
  };
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => strip(t));
  }
  const next = structuredClone(doc);
  const node = findMapNodeAny(next, id);
  if (!node || !strip(node)) return { doc };
  return { doc: next };
}

// ---------------------------------------------------------------------------
// Marker group cycling, Callout/multi-select markers & tags (Phase 7 Batch 3)
// ---------------------------------------------------------------------------

/** Step a grouped marker (Priority / Status / Mood / Vote) to the next member in its single-select
 *  group, or remove it after the last member. Ungrouped (free) markers return unchanged. Pure. */
export function cycleMarkerInList(icons: readonly string[], marker: string): string[] {
  const gid = markerGroupOf(marker);
  if (!gid) return [...icons];
  const group = MARKER_GROUPS.find((g) => g.id === gid);
  if (!group) return [...icons];
  const idx = group.members.indexOf(marker);
  if (idx < 0) return [...icons];
  const nextMember = idx + 1 < group.members.length ? group.members[idx + 1] : null;
  const out: string[] = [];
  let replaced = false;
  for (const ic of icons) {
    if (ic === marker) {
      if (nextMember && !replaced) {
        out.push(nextMember);
        replaced = true;
      }
    } else if (markerGroupOf(ic) !== gid) {
      out.push(ic);
    }
  }
  return out;
}

/** Toggle a marker on ANY node (main, floating, or Callout) with single-select group semantics. */
export function toggleMarkerAny(doc: MindMapDoc, id: string, marker: string): OpResult {
  const applyIcons = (t: { icons?: string[] }): boolean => {
    const nextIcons = toggleMarkerInList(t.icons ?? [], marker);
    t.icons = nextIcons.length > 0 ? nextIcons : undefined;
    return true;
  };
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => applyIcons(t));
  }
  const next = structuredClone(doc);
  const node = findMapNodeAny(next, id);
  if (!node) return { doc };
  applyIcons(node);
  return { doc: next };
}

/** Cycle a grouped marker on ANY node (main, floating, or Callout). */
export function cycleMarkerAny(doc: MindMapDoc, id: string, marker: string): OpResult {
  if (!markerGroupOf(marker)) return { doc };
  const applyCycle = (t: { icons?: string[] }): boolean => {
    const cur = t.icons ?? [];
    if (!cur.includes(marker)) return false;
    const nextIcons = cycleMarkerInList(cur, marker);
    t.icons = nextIcons.length > 0 ? nextIcons : undefined;
    return true;
  };
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => applyCycle(t));
  }
  const next = structuredClone(doc);
  const node = findMapNodeAny(next, id);
  if (!node || !applyCycle(node)) return { doc };
  return { doc: next };
}

/** Tri-state bulk marker toggle across any combination of main, floating, and Callout topics. */
export function bulkToggleIconAny(doc: MindMapDoc, ids: string[], icon: string): OpResult {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return { doc };
  const next = structuredClone(doc);
  const targets: { icons?: string[] }[] = [];
  for (const id of unique) {
    const coHit = locateInCallouts(next, id);
    if (coHit) {
      targets.push(coHit.kind === "callout" ? coHit.callout : coHit.node);
    } else {
      const n = findMapNodeAny(next, id);
      if (n) targets.push(n);
    }
  }
  if (targets.length === 0) return { doc };
  const allHave = targets.every((t) => (t.icons ?? []).includes(icon));
  for (const t of targets) {
    const cur = t.icons ?? [];
    const nextIcons = allHave
      ? cur.filter((x) => x !== icon)
      : cur.includes(icon)
        ? cur
        : toggleMarkerInList(cur, icon);
    t.icons = nextIcons.length > 0 ? nextIcons : undefined;
  }
  return { doc: next };
}

/** Tri-state bulk tag toggle across any combination of main, floating, and Callout topics. */
export function bulkToggleTagAny(doc: MindMapDoc, ids: string[], tag: string): OpResult {
  const clean = tag.trim();
  const unique = [...new Set(ids)];
  if (!clean || unique.length === 0) return { doc };
  const next = structuredClone(doc);
  const targets: { tags?: string[] }[] = [];
  for (const id of unique) {
    const coHit = locateInCallouts(next, id);
    if (coHit) {
      targets.push(coHit.kind === "callout" ? coHit.callout : coHit.node);
    } else {
      const n = findMapNodeAny(next, id);
      if (n) targets.push(n);
    }
  }
  if (targets.length === 0) return { doc };
  const lower = clean.toLowerCase();
  const allHave = targets.every((t) => (t.tags ?? []).some((x) => x.toLowerCase() === lower));
  for (const t of targets) {
    const cur = t.tags ?? [];
    const nextTags = allHave
      ? cur.filter((x) => x.toLowerCase() !== lower)
      : cur.some((x) => x.toLowerCase() === lower)
        ? cur
        : [...cur, clean];
    t.tags = nextTags.length > 0 ? nextTags : undefined;
  }
  return { doc: next };
}

/** Collect every distinct tag used anywhere in the map (central tree, floating topics, and Callouts). */
export function collectAllTags(doc: MindMapDoc): string[] {
  const seen = new Set<string>();
  const walkCallouts = (list?: Callout[]) => {
    for (const c of list ?? []) {
      for (const t of c.tags ?? []) seen.add(t);
      for (const ch of c.children ?? []) walkNode(ch);
      walkCallouts(c.callouts);
    }
  };
  const walkNode = (n: MapNode) => {
    for (const t of n.tags ?? []) seen.add(t);
    for (const ch of n.children) walkNode(ch);
    walkCallouts(n.callouts);
  };
  walkNode(doc.root);
  for (const f of doc.floatingTopics ?? []) walkNode(f);
  return [...seen];
}

// ---------------------------------------------------------------------------
// Phase 8: Task duration, resources, Kanban icon drop, & Callout-aware shiftDates
// ---------------------------------------------------------------------------

function pruneEmptyTask(target: { task?: MapNode["task"] }): void {
  const t = target.task;
  if (!t) return;
  const hasAny =
    t.progress !== undefined ||
    t.priority !== undefined ||
    t.start !== undefined ||
    t.due !== undefined ||
    t.durationDays !== undefined ||
    (t.resources !== undefined && t.resources.length > 0);
  if (!hasAny) target.task = undefined;
}

/** Set (or clear with undefined / <=0) `task.durationDays` on ANY topic (main, floating, Callout). */
export function setDurationAny(doc: MindMapDoc, id: string, days: number | undefined): OpResult {
  const normalized =
    days !== undefined && Number.isFinite(days) && days > 0
      ? Math.round(days * 10) / 10
      : undefined;
  const applyDur = (target: { task?: MapNode["task"] }): boolean => {
    if (target.task?.durationDays === normalized) return false;
    if (normalized === undefined) {
      if (!target.task) return false;
      const { durationDays: _, ...rest } = target.task;
      target.task = rest;
      pruneEmptyTask(target);
      return true;
    }
    target.task = { ...target.task, durationDays: normalized };
    return true;
  };
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => applyDur(t));
  }
  const next = structuredClone(doc);
  const node = findMapNodeAny(next, id);
  if (!node || !applyDur(node)) return { doc };
  return { doc: next };
}

/** Replace (or clear with []) `task.resources` on ANY topic (main, floating, Callout). */
export function setResourcesAny(doc: MindMapDoc, id: string, resources: string[]): OpResult {
  const clean: string[] = [];
  const seen = new Set<string>();
  for (const r of resources) {
    const trimmed = r.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
  }
  const applyRes = (target: { task?: MapNode["task"] }): boolean => {
    const cur = target.task?.resources ?? [];
    if (cur.length === clean.length && cur.every((v, i) => v === clean[i])) return false;
    if (clean.length === 0) {
      if (!target.task) return false;
      const { resources: _, ...rest } = target.task;
      target.task = rest;
      pruneEmptyTask(target);
      return true;
    }
    target.task = { ...target.task, resources: clean };
    return true;
  };
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => applyRes(t));
  }
  const next = structuredClone(doc);
  const node = findMapNodeAny(next, id);
  if (!node || !applyRes(node)) return { doc };
  return { doc: next };
}

/** Replace the marker list on ANY topic (main, floating, or Callout) — used by Kanban marker drops. */
export function setIconsAny(doc: MindMapDoc, id: string, icons: string[]): OpResult {
  const clean = icons.length > 0 ? [...icons] : undefined;
  if (locateInCallouts(doc, id)) {
    return mutateCalloutTarget(doc, id, (t) => {
      t.icons = clean;
      return true;
    });
  }
  return setIcons(doc, id, icons);
}

/** Shift every `task.start` and `task.due` by `days` across main topics, floating topics, AND
 *  Callouts. With `scopeId` omitted or equal to `doc.root.id`, shifts the whole map; otherwise
 *  shifts only that node/Callout and its descendants (including attached Callouts). */
export function shiftDatesAny(doc: MindMapDoc, days: number, scopeId?: string): OpResult {
  if (!Number.isFinite(days) || days === 0) return { doc };
  const next = structuredClone(doc);
  let changed = false;
  const shiftTask = (target: { task?: MapNode["task"] }) => {
    const t = target.task;
    if (!t) return;
    if (t.start) {
      t.start = addDaysISO(t.start, days);
      changed = true;
    }
    if (t.due) {
      t.due = addDaysISO(t.due, days);
      changed = true;
    }
  };
  const walkCallout = (c: Callout) => {
    shiftTask(c);
    for (const ch of c.children ?? []) walkNode(ch);
    for (const nested of c.callouts ?? []) walkCallout(nested);
  };
  const walkNode = (n: MapNode) => {
    shiftTask(n);
    for (const co of n.callouts ?? []) walkCallout(co);
    for (const ch of n.children) walkNode(ch);
  };

  if (!scopeId || scopeId === next.root.id) {
    walkNode(next.root);
    for (const f of next.floatingTopics ?? []) walkNode(f);
  } else {
    const coHit = locateInCallouts(next, scopeId);
    if (coHit) {
      if (coHit.kind === "callout") walkCallout(coHit.callout);
      else walkNode(coHit.node);
    } else {
      const target = findMapNodeAny(next, scopeId);
      if (target) walkNode(target);
    }
  }
  return changed ? { doc: next } : { doc };
}
