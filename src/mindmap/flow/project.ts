import type { Callout, MapNode, MindMapDoc } from "../../model/types";
import { outlineNumbers } from "../../outline";
import { type ProgressInfo, progressMap } from "../../progress";
import { conditionalActions, conditionalStyle, relationshipTypeIndex } from "../../rules";
import type { LayoutKind } from "../contract";
import { assignSides } from "./ops";
import { isGeometric } from "./shapes";
import {
  BOUNDARY_PAD,
  CROSSLINK_COLOR,
  SUMMARY_PAD,
  fontScaleFactor,
  resolveCalloutStyle,
  resolveLevelBox,
} from "./style";
import type { FlowEdge, TopicNode } from "./types";

// Pure projection: canonical MindMapDoc → React Flow nodes + edges (positions are 0,0
// here; layout.ts assigns them). One node per MapNode; one "branch" edge per parent→child;
// cross-links become "crosslink" edges; floating topics become detached nodes. Branch
// colour follows the palette cycled by root-branch (the MindManager "coloured branch"
// identity). Collapsed subtrees are omitted (the node stays, flagged hasChildren). Pure +
// unit-tested — the read-only render and (later) the SVG export both build on it.

const FALLBACK_PALETTE = [
  "#E8593C",
  "#3B8BD4",
  "#27500A",
  "#BA7517",
  "#72243E",
  "#0C447C",
  "#993C1D",
];
const ROOT_COLOR = "#26215c";

export interface ProjectResult {
  nodes: TopicNode[];
  edges: FlowEdge[];
}

/** Org-chart layouts (vertical hierarchy) draw right-angle elbow connectors, not the organic taper. */
const isOrg = (k: LayoutKind): boolean => k === "org-down" || k === "org-up";

export function project(
  doc: MindMapDoc,
  palette: string[] = FALLBACK_PALETTE,
  numbered = false,
  kind: LayoutKind = "side",
  rollupTitles?: ReadonlyMap<string, string>,
): ProjectResult {
  const pal = palette.length > 0 ? palette : FALLBACK_PALETTE;
  const connectorStyle = doc.meta?.connectorStyle;
  const branchGrowth = doc.meta?.branchGrowth;
  // Map-wide typography: one scale factor + base family for every node, so the canvas, the layout
  // estimate, and the exporter (all read from TopicData) size + render type identically.
  const fontScale = fontScaleFactor(doc.meta?.fontScale);
  const fontFamily = doc.meta?.fontFamily;
  const nodes: TopicNode[] = [];
  const edges: FlowEdge[] = [];
  // Auto-numbering is a view concern: numbers are computed from the tree and shown as a prefix,
  // never written into the model's `topic` (so exports/search/outline stay clean).
  const numbers = numbered ? outlineNumbers(doc.root, doc.meta?.numberStyle) : undefined;
  // Task progress rolls up per subtree; compute once for the central tree + each floating root.
  const progress = new Map<string, ProgressInfo>(progressMap(doc.root));
  for (const f of doc.floatingTopics ?? []) for (const [k, v] of progressMap(f)) progress.set(k, v);
  // Conditional formatting: a view-only style layered *under* each node's own style.
  const rules = doc.rules ?? [];
  // Per-node relationship-type sets, so a "relationshipType" rule can match endpoints — whether it's
  // a rule's primary condition or one of its AND-ed `also` clauses. Built once (the whole map's links)
  // rather than per node. Empty when no rule needs it — cheap either way.
  const relTypes = rules.some(
    (r) => r.kind === "relationshipType" || r.also?.some((c) => c.kind === "relationshipType"),
  )
    ? relationshipTypeIndex(doc.links)
    : undefined;

  // Per-node boundary & summary headroom: reserve outer padding on the minimal top-level member
  // node(s) of each boundary / summary so boxes, cloud scallops, title tabs, and summary brackets
  // never collide with neighbouring branches.
  const boundaryPadByNode = new Map<string, { top: number; bottom: number; outer: number }>();
  if (doc.boundaries?.length || doc.summaries?.length) {
    const parentOf = new Map<string, string>();
    const order: string[] = [];
    const indexTree = (n: MapNode, pid?: string) => {
      if (pid !== undefined) parentOf.set(n.id, pid);
      order.push(n.id);
      for (const c of n.children) indexTree(c, n.id);
    };
    indexTree(doc.root);
    for (const f of doc.floatingTopics ?? []) indexTree(f);
    const addPad = (id: string, top: number, bottom: number, outer: number) => {
      const prev = boundaryPadByNode.get(id);
      if (prev) {
        prev.top += top;
        prev.bottom += bottom;
        prev.outer += outer;
      } else {
        boundaryPadByNode.set(id, { top, bottom, outer });
      }
    };
    const minimalHeads = (nodeIds: readonly string[]) => {
      const set = new Set(nodeIds);
      return order.filter((id) => {
        if (!set.has(id) || id === doc.root.id) return false;
        const pid = parentOf.get(id);
        return !pid || !set.has(pid);
      });
    };
    for (const b of doc.boundaries ?? []) {
      const heads = minimalHeads(b.nodeIds);
      if (heads.length === 0) continue;
      const cloudExtra = b.shape === "cloud" ? 10 : 0;
      const tabExtra = b.label?.trim() ? 20 : 0;
      const padTop = BOUNDARY_PAD + cloudExtra + tabExtra + 14;
      const padBottom = BOUNDARY_PAD + cloudExtra + 14;
      const padOuter = BOUNDARY_PAD + cloudExtra + 8;
      if (heads.length === 1) {
        addPad(heads[0], padTop, padBottom, padOuter);
      } else {
        addPad(heads[0], padTop, 0, padOuter);
        addPad(heads[heads.length - 1], 0, padBottom, padOuter);
        for (let i = 1; i < heads.length - 1; i++) addPad(heads[i], 0, 0, padOuter);
      }
    }
    for (const s of doc.summaries ?? []) {
      const heads = minimalHeads(s.nodeIds);
      if (heads.length === 0) continue;
      const padV = SUMMARY_PAD + 4;
      if (heads.length === 1) {
        addPad(heads[0], padV, padV, 0);
      } else {
        addPad(heads[0], padV, 0, 0);
        addPad(heads[heads.length - 1], 0, padV, 0);
      }
    }
  }

  const emit = (
    node: MapNode,
    parentId: string | undefined,
    depth: number,
    side: "left" | "right",
    color: string,
    floating: boolean,
    isRoot: boolean,
    recurse = true,
    // The layout governing the edge INTO this node (= the layout that placed it). Org layouts → the
    // branch renders as a right-angle elbow. A node's own `layout` override governs its children.
    edgeLayout: LayoutKind = kind,
    // How many children the parent has (the fan size of the edge INTO this node) — thins the trunk for
    // dense fans so the shared origin doesn't blob.
    parentFan = 0,
    // Whether the parent renders as a boxless underline leaf (so horizontal branches leave from its
    // bottom underline seamlessly, MindManager-style).
    parentUnderline = false,
    // Callout subtree context: when set, this MapNode is a child subtopic growing inside a Callout.
    calloutCtx?: { color?: string; stroke: string },
    // Inherited branch connector line style from ancestors (cascades down like `branchColor`).
    inheritedDash?: "solid" | "dashed" | "dotted",
  ): void => {
    // Conditional-formatting *actions* (view-only, like condStyle): rule-applied markers + branch
    // colour. Merged into the projected `icons` / `branchColor` here, so TopicNode AND the SVG export
    // (both read this projected data) render them identically — canvas == export, nothing baked into
    // the model.
    const actions = conditionalActions(
      node,
      rules,
      progress.get(node.id)?.progress,
      undefined,
      relTypes?.get(node.id),
    );
    // A node's own `branchColor` override (if set) recolours it AND its subtree (inherited via the
    // `color` passed down to children); a rule-applied branch colour is next; otherwise it keeps the
    // inherited auto-palette colour. `||` (not `??`): an imported/hand-edited "" branchColor must fall
    // back, not pass through as an empty stroke (setBranchColor already normalises "" → undefined).
    const nodeColor = calloutCtx
      ? calloutCtx.stroke
      : node.branchColor || actions.branchColor || color;
    const nodeDash = calloutCtx ? node.lineDash : (node.lineDash ?? inheritedDash);
    // Rule markers are unioned onto the node's own (deduped, node's first), so manual + auto coexist.
    const icons = actions.icons.length
      ? [...(node.icons ?? []), ...actions.icons.filter((ic) => !node.icons?.includes(ic))]
      : node.icons;
    // This node's children are governed by its own layout override, else the layout that placed it.
    // A subtree that grows LEFT (the two-sided map's left half, or an all-left layout) wants its
    // collapse toggle on the left (leaf-facing) edge — MindManager-style.
    const childLayout = (node.layout as LayoutKind | undefined) ?? edgeLayout;
    const tipLeft = childLayout === "left" || (childLayout === "side" && side === "left");
    const tipSide =
      childLayout === "org-down"
        ? "bottom"
        : childLayout === "org-up"
          ? "top"
          : tipLeft
            ? "left"
            : undefined;
    // Conditional formatting is a separate view-only overlay (merged under `style` at render),
    // so the model + fromFlow stay lossless — nothing bakes into node.style.
    const condStyle = conditionalStyle(
      node,
      rules,
      progress.get(node.id)?.progress,
      undefined,
      relTypes?.get(node.id),
    );
    const effectiveStyle = condStyle ? { ...condStyle, ...node.style } : node.style;
    const { underlineLeaf } = calloutCtx
      ? { underlineLeaf: false }
      : resolveLevelBox({
          isRoot,
          geom: isGeometric(isRoot ? undefined : effectiveStyle?.shape),
          depth,
          style: effectiveStyle,
        });
    nodes.push({
      id: node.id,
      type: "topic",
      position: { x: 0, y: 0 },
      data: {
        topic: node.topic,
        topicRich: node.topicRich,
        number: calloutCtx ? undefined : numbers?.get(node.id),
        note: node.note,
        hyperlink: node.hyperlink,
        image: node.image,
        icons,
        tags: node.tags,
        rollup: node.rollup,
        // The bound source map's title (resolved from the library) so the node's ⤵ badge can name it
        // (I11); undefined when the source map isn't in the local library.
        rollupTitle: node.rollup ? rollupTitles?.get(node.rollup) : undefined,
        style: node.style,
        condStyle,
        pos: node.pos,
        layout: node.layout,
        isRoot,
        depth,
        branchColor: nodeColor,
        side,
        tipLeft: tipLeft || undefined,
        tipSide,
        collapsed: Boolean(node.collapsed),
        hasChildren: node.children.length > 0,
        hiddenCount: node.collapsed ? node.children.length : undefined,
        childTitles: node.collapsed ? node.children.slice(0, 6).map((c) => c.topic) : undefined,
        progress: progress.get(node.id),
        due: node.task?.due,
        start: node.task?.start,
        durationDays: node.task?.durationDays,
        resources: node.task?.resources,
        priority: node.task?.priority,
        attachmentCount: node.attachments?.length,
        attachmentNames: node.attachments?.map((a) => a.name),
        floating,
        locked: node.locked,
        fontScale,
        fontFamily,
        ...(node.callouts?.length ? { callouts: node.callouts } : {}),
        ...(boundaryPadByNode.has(node.id) ? { boundaryPad: boundaryPadByNode.get(node.id) } : {}),
        ...(calloutCtx ? { inCallout: true, calloutColor: calloutCtx.color } : {}),
      },
      // A locked node can't be dragged (move in freeform / reparent in the auto-layouts); undefined
      // leaves React Flow's global `nodesDraggable` in charge for everyone else.
      draggable: node.locked ? false : undefined,
    });
    if (parentId !== undefined) {
      edges.push({
        id: `e:${parentId}:${node.id}`,
        source: parentId,
        target: node.id,
        type: "branch", // a floating tapered edge — routes itself from the node borders
        data: {
          depth,
          branchColor: nodeColor,
          crosslink: false,
          elbow: calloutCtx ? false : isOrg(edgeLayout),
          connectorStyle,
          branchGrowth,
          fanCount: parentFan,
          dash: nodeDash === "solid" ? undefined : nodeDash,
          sourceUnderline: parentUnderline || undefined,
          targetUnderline: underlineLeaf || undefined,
        },
      });
    }
    // Emit Callout Topics anchored onto this node (even when this node's own subtopics are collapsed,
    // matching MindManager: collapsing a topic hides its children, not its own attached callouts).
    if (node.callouts?.length) {
      for (const co of node.callouts) emitCallout(co, node.id, side, floating);
    }
    // Collapsed → keep the node (with hasChildren) but omit its descendants. The root is
    // emitted with recurse=false so its children are emitted once, per-branch (colour/side).
    if (node.collapsed || !recurse) return;
    // `childLayout` (computed above for the toggle side) also governs this node's children's edges.
    // The fan size carried on each child's edge = how many children share this node's origin.
    const fan = node.children.length;
    for (const child of node.children) {
      emit(
        child,
        node.id,
        depth + 1,
        side,
        nodeColor,
        floating,
        false,
        true,
        childLayout,
        fan,
        underlineLeaf,
        calloutCtx,
        calloutCtx ? undefined : nodeDash,
      );
    }
  };

  /** Emit a MindManager Callout Topic as a real TopicNode + straight stem edge, followed by its
   *  child subtopics (when expanded) and any nested callouts anchored on it. */
  const emitCallout = (
    co: Callout,
    hostId: string,
    hostSide: "left" | "right",
    floating: boolean,
  ): void => {
    const cs = resolveCalloutStyle(co.color);
    // MindManager rule: a callout inherits its host branch's side (left-side hosts grow callout
    // subtopics strictly to the left; right-side hosts grow to the right) unless explicitly pinned.
    const growSide: "left" | "right" = co.side ?? hostSide;
    const growLayout: LayoutKind = growSide === "left" ? "left" : "right";
    const kids = co.children ?? [];
    nodes.push({
      id: co.id,
      type: "topic",
      position: { x: 0, y: 0 },
      data: {
        topic: co.text,
        topicRich: co.topicRich,
        note: co.note,
        hyperlink: co.hyperlink,
        image: co.image,
        icons: co.icons,
        tags: co.tags,
        style: co.style,
        isRoot: false,
        depth: 1,
        branchColor: cs.stroke,
        side: growSide,
        tipLeft: growSide === "left" ? true : undefined,
        tipSide: growSide === "left" ? "left" : undefined,
        collapsed: Boolean(co.collapsed),
        hasChildren: kids.length > 0,
        hiddenCount: co.collapsed ? kids.length : undefined,
        childTitles: co.collapsed ? kids.slice(0, 6).map((c) => c.topic) : undefined,
        due: co.task?.due,
        start: co.task?.start,
        durationDays: co.task?.durationDays,
        resources: co.task?.resources,
        priority: co.task?.priority,
        attachmentCount: co.attachments?.length,
        attachmentNames: co.attachments?.map((a) => a.name),
        floating,
        fontScale,
        fontFamily,
        isCallout: true,
        calloutHostId: hostId,
        calloutOffset: { dx: co.dx, dy: co.dy },
        calloutColor: co.color,
        ...(co.callouts?.length ? { callouts: co.callouts } : {}),
      },
    });
    edges.push({
      id: `e:${hostId}:${co.id}`,
      source: hostId,
      target: co.id,
      type: "branch",
      data: {
        depth: 1,
        branchColor: cs.stroke,
        crosslink: false,
        calloutStem: true,
      },
    });
    if (!co.collapsed && kids.length > 0) {
      const ctx = { color: co.color, stroke: cs.stroke };
      for (const ch of kids) {
        emit(
          ch,
          co.id,
          2,
          growSide,
          cs.stroke,
          floating,
          false,
          true,
          growLayout,
          kids.length,
          false,
          ctx,
        );
      }
    }
    if (co.callouts?.length) {
      for (const nested of co.callouts) emitCallout(nested, co.id, growSide, floating);
    }
  };

  const root = doc.root;
  const rootFan = root.children.length;
  const sides = assignSides(root.children);
  // In a two-sided map where every root child is pinned left, place the root's toggle on the left
  // outgoing branch instead of an empty right edge.
  const rootSide: "left" | "right" =
    sides.length > 0 && sides.every((s) => s === "left") ? "left" : "right";
  emit(root, undefined, 0, rootSide, ROOT_COLOR, false, true, false);
  const rootDash = root.lineDash;
  if (!root.collapsed) {
    root.children.forEach((child, i) => {
      emit(
        child,
        root.id,
        1,
        sides[i],
        pal[i % pal.length],
        false,
        false,
        true,
        kind,
        rootFan,
        false,
        undefined,
        rootDash,
      );
    });
  }

  // Floating topics: each a detached subtree (no edge to the root). Each gets its own palette colour
  // (cycled) rather than a washed-out grey, so a floating cluster reads like a normal coloured mini-map
  // (MindManager). Floating subtrees are always placed horizontally (placeFloating), so their branches
  // stay organic even in an org-chart map. A sticky note keeps its explicit amber style (set per-node).
  (doc.floatingTopics ?? []).forEach((floating, i) => {
    const floatSide: "left" | "right" = floating.side === "left" ? "left" : "right";
    emit(floating, undefined, 1, floatSide, pal[i % pal.length], true, false, true, floatSide);
  });

  // Cross-links: dashed, labelled relationship edges (floating custom edge).
  const lineJumps = Boolean(doc.meta?.lineJumps);
  for (const link of doc.links ?? []) {
    edges.push({
      id: link.id,
      source: link.from,
      target: link.to,
      type: "crosslink",
      label: link.label,
      data: {
        depth: 0,
        branchColor: CROSSLINK_COLOR,
        crosslink: true,
        lineJumps,
        arrow: link.arrow,
        color: link.color,
        width: link.width,
        dash: link.dash,
        curve: link.curve,
        c1: link.c1,
        c2: link.c2,
        linkType: link.type,
        showLinkTypes: Boolean(doc.meta?.showLinkTypes),
      },
    });
  }

  return { nodes, edges };
}
