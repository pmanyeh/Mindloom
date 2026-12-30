import { describe, expect, it } from "vitest";
import { agendaBuckets } from "../src/agenda";
import { filterResult } from "../src/filter";
import { parseMmap } from "../src/import/mmap";
import { buildInteractiveHtml } from "../src/io/interactiveHtml";
import { toMmap } from "../src/io/mmap";
import {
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
  clampImageSize,
  clearFloatingPos,
  collectAllTags,
  collectCalloutSubtreeIds,
  collectSubtreeIds,
  cycleMarkerAny,
  cycleMarkerInList,
  detachBranchAt,
  duplicateInCallout,
  expandBoundariesForNewChildren,
  expandSummariesForNewChildren,
  extractNodeFormat,
  filterTreePositionChanges,
  findAnyCalloutHost,
  findDirectHitNode,
  findNodeOrCalloutAsMapNode,
  groupSummaryNodes,
  indentInCallout,
  insertParentInCallout,
  isInsideCallout,
  locateInCallouts,
  mapNodeToCalloutClip,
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
  walkAllCallouts,
} from "../src/mindmap/flow/calloutTree";
import {
  collapseBranchDeep,
  expandBranchToLevel,
  expandNextLevel,
} from "../src/mindmap/flow/expandLevels";
import { buildFlowSvg } from "../src/mindmap/flow/exportSvg";
import { branchRender, isTaperBranch } from "../src/mindmap/flow/floating";
import { crosslinkBezier, crosslinkGeometry } from "../src/mindmap/flow/floating";
import { computeLayout, estimateSizeOf } from "../src/mindmap/flow/layout";
import {
  addChild,
  detachBranch,
  effectiveLineDash,
  setLineDash,
  setLinkStyle,
} from "../src/mindmap/flow/ops";
import { project } from "../src/mindmap/flow/project";
import { resolveSelectedEdge } from "../src/mindmap/flow/selectionResolve";
import { resolveSelectedNode, resolveSelectedOverlay } from "../src/mindmap/flow/selectionResolve";
import { summaryBracketPath } from "../src/mindmap/flow/style";
import type { MindMapDoc } from "../src/model/types";

const baseDoc = (): MindMapDoc => ({
  schemaVersion: 1,
  id: "d1",
  title: "Central",
  root: {
    id: "r",
    topic: "Central",
    children: [
      { id: "a", topic: "Main A", children: [] },
      { id: "b", topic: "Main B", children: [] },
    ],
  },
  floatingTopics: [{ id: "f", topic: "Float", children: [] }],
});

describe("calloutTree recursive MindManager callout ops", () => {
  it("creates callouts on main topics, floating topics, callouts, and callout children", () => {
    const r1 = addCalloutToTarget(baseDoc(), "a", "Callout 1", "#cf4d0c");
    const c1 = r1.selectId ?? "";
    expect(c1).not.toBe("");
    expect(isInsideCallout(r1.doc, c1)).toBe(true);
    expect(isInsideCallout(r1.doc, "a")).toBe(false);

    // Add child subtopic + grandchild to callout
    const r2 = addChildInCallout(r1.doc, c1, "Sub 1");
    const s1 = r2.selectId ?? "";
    const r3 = addChildInCallout(r2.doc, s1, "Grand 1");
    const g1 = r3.selectId ?? "";

    // Nested callout directly on Callout 1 AND on its child Sub 1
    const r4 = addCalloutToTarget(r3.doc, c1, "Nested on C1");
    const nc1 = r4.selectId ?? "";
    const r5 = addCalloutToTarget(r4.doc, s1, "Nested on S1");
    const ns1 = r5.selectId ?? "";

    // Floating topic callout
    const r6 = addCalloutToTarget(r5.doc, "f", "Float callout");
    const fc = r6.selectId ?? "";

    expect(findAnyCalloutHost(r6.doc, c1)?.id).toBe(c1);
    expect(findAnyCalloutHost(r6.doc, s1)?.id).toBe(s1);
    expect(findAnyCalloutHost(r6.doc, "missing")).toBeNull();
    expect(findNodeOrCalloutAsMapNode(r6.doc, c1)?.topic).toBe("Callout 1");
    expect(findNodeOrCalloutAsMapNode(r6.doc, g1)?.topic).toBe("Grand 1");
    expect(findNodeOrCalloutAsMapNode(r6.doc, "missing")).toBeNull();

    const visited: string[] = [];
    walkAllCallouts(r6.doc, (_hostId, c) => visited.push(c.id));
    expect(visited).toEqual(expect.arrayContaining([c1, nc1, ns1, fc]));
  });

  it("supports sibling creation, parent insertion, rename, reorder, indent, outdent, and metadata mutations", () => {
    const r1 = addCalloutToTarget(baseDoc(), "a", "C1");
    const c1 = r1.selectId ?? "";
    // Sibling of a callout root adds another callout on the same host
    const r2 = addSiblingInCallout(r1.doc, c1, "C2");
    const c2 = r2.selectId ?? "";
    expect(r2.doc.root.children[0].callouts?.map((c) => c.id)).toEqual([c1, c2]);

    // Sibling before
    const r2b = addSiblingInCallout(r2.doc, c2, "C1.5", true);
    expect(r2b.doc.root.children[0].callouts).toHaveLength(3);

    // Move sibling up/down on callouts
    const movedUp = moveSiblingInCallout(r2.doc, c2, "up");
    expect(movedUp.doc.root.children[0].callouts?.map((c) => c.id)).toEqual([c2, c1]);
    expect(moveSiblingInCallout(movedUp.doc, c2, "up").doc).toBe(movedUp.doc); // already first

    // Children inside callout
    const r3 = addChildInCallout(r1.doc, c1, "Sub 1");
    const s1 = r3.selectId ?? "";
    const r4 = addSiblingInCallout(r3.doc, s1, "Sub 2");
    const s2 = r4.selectId ?? "";

    // Insert parent above callout child (no-op on callout root)
    expect(insertParentInCallout(r4.doc, c1, "X").doc).toBe(r4.doc);
    const r5 = insertParentInCallout(r4.doc, s2, "Mid");
    const mid = r5.selectId ?? "";
    expect(findNodeOrCalloutAsMapNode(r5.doc, mid)?.children[0].id).toBe(s2);

    // Indent / outdent callout children
    const ind = indentInCallout(r4.doc, s2);
    expect(findNodeOrCalloutAsMapNode(ind.doc, s1)?.children[0].id).toBe(s2);
    const out = outdentInCallout(ind.doc, s2);
    expect(findNodeOrCalloutAsMapNode(out.doc, c1)?.children.map((x) => x.id)).toEqual([s1, s2]);
    // Direct child of callout root cannot outdent further
    expect(outdentInCallout(out.doc, s1).doc).toBe(out.doc);

    // Rename callout root & child
    const rn1 = renameInCallout(r4.doc, c1, "Renamed C1", "<b>Renamed C1</b>");
    expect(findNodeOrCalloutAsMapNode(rn1.doc, c1)?.topic).toBe("Renamed C1");
    expect(findNodeOrCalloutAsMapNode(rn1.doc, c1)?.topicRich).toBe("<b>Renamed C1</b>");
    const rn2 = renameInCallout(rn1.doc, s1, "Renamed S1");
    expect(findNodeOrCalloutAsMapNode(rn2.doc, s1)?.topic).toBe("Renamed S1");

    // Mutate metadata (note/icons) + colour + move offset
    const m1 = mutateCalloutTarget(rn2.doc, c1, (t) => {
      t.note = "Important note";
      t.icons = ["flag-red"];
      return true;
    });
    expect(resolveSelectedNode(m1.doc, c1)).toEqual({
      id: c1,
      topic: "Renamed C1",
      note: "Important note",
    });
    expect(resolveSelectedOverlay(m1.doc, { kind: "callout", id: c1 })?.label).toBe("Renamed C1");
    expect(mutateCalloutTarget(m1.doc, c1, () => false).doc).toBe(m1.doc);

    const col = setCalloutColorById(m1.doc, c1, "#3f6fb0");
    expect(locateInCallouts(col.doc, c1)?.kind).toBe("callout");
    const mv = moveCalloutById(col.doc, c1, 45, -60);
    expect(moveCalloutById(mv.doc, c1, 45, -60).doc).toBe(mv.doc); // same offset no-op
    expect(mv.doc.root.children[0].callouts?.[0]).toMatchObject({ dx: 45, dy: -60 });
  });

  it("reparents callouts across hosts with cycle guard, pastes with fresh IDs, and prunes dangling links on delete", () => {
    const r1 = addCalloutToTarget(baseDoc(), "a", "Parent C", "#c2701a");
    const c1 = r1.selectId ?? "";
    const r2 = addChildInCallout(r1.doc, c1, "Child 1");
    const s1 = r2.selectId ?? "";
    const r3 = addCalloutToTarget(r2.doc, c1, "Nested C");
    const nc1 = r3.selectId ?? "";

    // Cannot reparent onto self, current host, or own descendant
    expect(reparentCalloutHost(r3.doc, c1, c1).doc).toBe(r3.doc);
    expect(reparentCalloutHost(r3.doc, c1, "a").doc).toBe(r3.doc);
    expect(reparentCalloutHost(r3.doc, c1, s1).doc).toBe(r3.doc);
    expect(reparentCalloutHost(r3.doc, c1, nc1).doc).toBe(r3.doc);

    // Reparent onto Main B carries full subtree
    const rep = reparentCalloutHost(r3.doc, c1, "b");
    expect(rep.doc.root.children[0].callouts).toBeUndefined();
    const movedCallout = rep.doc.root.children[1].callouts?.[0];
    expect(movedCallout?.id).toBe(c1);
    if (!movedCallout) throw new Error("expected moved callout");
    expect(collectCalloutSubtreeIds(movedCallout)).toEqual(new Set([c1, s1, nc1]));

    // Paste onto Main A mints fresh IDs for callout, children, and nested callouts
    const pasted = pasteCalloutToTarget(rep.doc, "a", movedCallout);
    const pId = pasted.selectId ?? "";
    expect(pId).not.toBe(c1);
    const pastedCallout = pasted.doc.root.children[0].callouts?.[0];
    expect(pastedCallout?.children?.[0].id).not.toBe(s1);
    expect(pastedCallout?.callouts?.[0].id).not.toBe(nc1);

    // Graft copied MapNode subtrees under a Callout root AND under a Callout child, plus duplicate
    expect(addSubtreeInCallout(rep.doc, c1, []).doc).toBe(rep.doc);
    expect(
      addSubtreeInCallout(rep.doc, "missing", [{ id: "x", topic: "X", children: [] }]).doc,
    ).toBe(rep.doc);
    expect(duplicateInCallout(rep.doc, "missing").doc).toBe(rep.doc);
    const graftedOnRoot = addSubtreeInCallout(rep.doc, c1, [
      { id: "orig", topic: "Grafted", children: [{ id: "orig-c", topic: "Inner", children: [] }] },
    ]);
    const gId = graftedOnRoot.selectId ?? "";
    expect(gId).not.toBe("orig");
    expect(findNodeOrCalloutAsMapNode(graftedOnRoot.doc, gId)?.children[0].topic).toBe("Inner");
    const graftedOnChild = addSubtreeInCallout(graftedOnRoot.doc, s1, [
      { id: "sub-x", topic: "Under Child", children: [] },
    ]);
    expect(findNodeOrCalloutAsMapNode(graftedOnChild.doc, s1)?.children[0].topic).toBe(
      "Under Child",
    );
    const dupChild = duplicateInCallout(graftedOnChild.doc, s1);
    expect(dupChild.selectId).not.toBe(s1);
    expect(findNodeOrCalloutAsMapNode(dupChild.doc, c1)?.children).toHaveLength(3);
    const dupRoot = duplicateInCallout(dupChild.doc, c1);
    expect(dupRoot.selectId).not.toBe(c1);
    expect(dupRoot.doc.root.children[1].callouts).toHaveLength(2);

    // MindManager paste conversions: branch ↔ callout & paste-as-next-sibling across all host kinds
    expect(pasteNodesAsCallouts(rep.doc, "a", []).doc).toBe(rep.doc);
    expect(pasteSubtreeAsNextSibling(rep.doc, "a", []).doc).toBe(rep.doc);
    expect(
      pasteSubtreeAsNextSibling(rep.doc, "missing", [{ id: "x", topic: "X", children: [] }]).doc,
    ).toBe(rep.doc);
    const branchClip = {
      id: "src-1",
      topic: "Branch Topic",
      note: "memo",
      children: [{ id: "src-c", topic: "Leaf", children: [] }],
    };
    const asCallout = pasteNodesAsCallouts(rep.doc, "a", [branchClip]);
    expect(asCallout.doc.root.children[0].callouts?.[0]).toMatchObject({
      text: "Branch Topic",
      note: "memo",
    });
    expect(asCallout.doc.root.children[0].callouts?.[0]?.children?.[0]?.topic).toBe("Leaf");
    const backToNode = calloutToMapNodeFresh(mapNodeToCalloutClip(branchClip));
    expect(backToNode.topic).toBe("Branch Topic");
    expect(backToNode.children[0].id).not.toBe("src-c");

    // Paste as next sibling on root (appends child), root child (preserves side), floating topic,
    // callout root (adds sibling callout), and callout child (inserts sibling child)
    const nextOnRoot = pasteSubtreeAsNextSibling(rep.doc, "r", [branchClip]);
    expect(nextOnRoot.doc.root.children.at(-1)?.topic).toBe("Branch Topic");
    const sidedDoc: MindMapDoc = {
      ...rep.doc,
      root: {
        ...rep.doc.root,
        children: [
          { ...rep.doc.root.children[0], side: "left" },
          ...rep.doc.root.children.slice(1),
        ],
      },
    };
    const nextOnSided = pasteSubtreeAsNextSibling(sidedDoc, "a", [branchClip]);
    expect(nextOnSided.doc.root.children[1]).toMatchObject({ topic: "Branch Topic", side: "left" });
    const nextOnFloat = pasteSubtreeAsNextSibling(rep.doc, "f", [branchClip]);
    expect(nextOnFloat.doc.floatingTopics).toHaveLength(2);
    const nextOnCalloutRoot = pasteSubtreeAsNextSibling(rep.doc, c1, [branchClip]);
    expect(nextOnCalloutRoot.doc.root.children[1].callouts).toHaveLength(2);
    const nextOnCalloutChild = pasteSubtreeAsNextSibling(rep.doc, s1, [branchClip]);
    expect(nextOnCalloutChild.doc.root.children[1].callouts?.[0]?.children).toHaveLength(2);
    const calloutNextOnCallout = pasteCalloutAsNextSibling(rep.doc, c1, { text: "Sib C" });
    expect(calloutNextOnCallout.doc.root.children[1].callouts).toHaveLength(2);
    const calloutNextOnTopic = pasteCalloutAsNextSibling(rep.doc, "a", { text: "Sib Topic" });
    expect(calloutNextOnTopic.doc.root.children[1].topic).toBe("Sib Topic");

    // Delete callout child + callout root prunes dangling links/boundaries/summaries
    const withLink: MindMapDoc = {
      ...rep.doc,
      links: [{ id: "l1", from: "a", to: s1 }],
      boundaries: [{ id: "bd1", nodeIds: [s1] }],
      summaries: [{ id: "sm1", nodeIds: [c1] }],
    };
    const delChild = removeInCallout(withLink, s1);
    expect(delChild.doc.links).toBeUndefined();
    expect(delChild.doc.boundaries).toBeUndefined();
    expect(delChild.selectId).toBe(c1);

    const delCallout = removeInCallout(delChild.doc, c1);
    expect(delCallout.doc.root.children[1].callouts).toBeUndefined();
    expect(delCallout.doc.summaries).toBeUndefined();
    expect(delCallout.selectId).toBe("b");
  });

  it("toggles collapse and supports MindManager Expand Levels on callout trees", () => {
    const r1 = addCalloutToTarget(baseDoc(), "a", "C1");
    const c1 = r1.selectId ?? "";
    const r2 = addChildInCallout(r1.doc, c1, "Sub 1");
    const s1 = r2.selectId ?? "";
    const r3 = addChildInCallout(r2.doc, s1, "Leaf 1");

    const folded = toggleCollapseInCallout(r3.doc, c1);
    expect(folded.doc.root.children[0].callouts?.[0].collapsed).toBe(true);

    const lvl1 = expandBranchToLevel(folded.doc, c1, 1);
    expect(lvl1.doc.root.children[0].callouts?.[0].collapsed).toBe(false);
    expect(lvl1.doc.root.children[0].callouts?.[0].children?.[0].collapsed).toBe(true);

    const next = expandNextLevel(lvl1.doc, c1);
    expect(next.doc.root.children[0].callouts?.[0].children?.[0].collapsed).toBe(false);

    const deep = collapseBranchDeep(next.doc, c1);
    expect(deep.doc.root.children[0].callouts?.[0].collapsed).toBe(true);
    expect(deep.doc.root.children[0].callouts?.[0].children?.[0].collapsed).toBe(true);
  });
});

describe("callout topic projection, layout, SVG export, and interactive HTML5 export", () => {
  it("projects callout trees as real TopicNodes + calloutStem edges and lays them out with headroom", () => {
    const r1 = addCalloutToTarget(baseDoc(), "a", "Top Callout", "#cf4d0c");
    const c1 = r1.selectId ?? "";
    const r2 = addChildInCallout(r1.doc, c1, "Callout Child 1");
    const s1 = r2.selectId ?? "";
    const r3 = addChildInCallout(r2.doc, c1, "Callout Child 2");
    const s2 = r3.selectId ?? "";
    const r4 = addCalloutToTarget(r3.doc, c1, "Nested Callout");
    const nc1 = r4.selectId ?? "";

    const proj = project({ ...r4.doc, meta: { connectorStyle: "elbow" } });
    const cNode = proj.nodes.find((n) => n.id === c1);
    const s1Node = proj.nodes.find((n) => n.id === s1);
    const ncNode = proj.nodes.find((n) => n.id === nc1);
    expect(cNode?.data.isCallout).toBe(true);
    expect(cNode?.data.calloutHostId).toBe("a");
    expect(s1Node?.data.inCallout).toBe(true);
    expect(ncNode?.data.calloutHostId).toBe(c1);
    // Callout child branches inherit the map's connectorStyle (e.g. elbow) rather than forcing curved
    const childEdge = proj.edges.find((e) => e.source === c1 && e.target === s1);
    expect(childEdge?.data?.connectorStyle).toBe("elbow");

    const stemEdge = proj.edges.find((e) => e.source === "a" && e.target === c1);
    expect(stemEdge?.data?.calloutStem).toBe(true);
    expect(isTaperBranch(stemEdge?.data ?? {})).toBe(false);

    const stemPaint = branchRender(
      { cx: 100, cy: 100, w: 80, h: 30 },
      { cx: 100, cy: 40, w: 70, h: 26 },
      "top",
      { calloutStem: true, branchColor: "#cf4d0c" },
    );
    expect(stemPaint.stroke).toBe("#cf4d0c");
    expect(stemPaint.d).toContain("M ");

    const sizeOf = estimateSizeOf(proj.nodes);
    const pos = computeLayout(proj.nodes, proj.edges, sizeOf, "side");
    const aPos = pos.get("a");
    const cPos = pos.get(c1);
    const s1Pos = pos.get(s1);
    const s2Pos = pos.get(s2);
    const ncPos = pos.get(nc1);
    if (!aPos || !cPos || !s1Pos || !s2Pos || !ncPos) throw new Error("expected layout positions");
    // Callout sits above host A; nested callout sits above C1; children sit to the right of C1
    expect(cPos.y).toBeLessThan(aPos.y);
    expect(ncPos.y).toBeLessThan(cPos.y);
    expect(s1Pos.x).toBeGreaterThan(cPos.x);
    expect(s2Pos.y).toBeGreaterThan(s1Pos.y);

    // Collapsing callout hides its children while keeping the callout itself visible
    const collapsed = toggleCollapseInCallout(r4.doc, c1).doc;
    const projCollapsed = project(collapsed);
    expect(projCollapsed.nodes.some((n) => n.id === c1)).toBe(true);
    expect(projCollapsed.nodes.some((n) => n.id === s1)).toBe(false);

    // SVG export with live rects renders projected callout nodes cleanly without duplicate legacy bubbles
    const rects = new Map(
      proj.nodes.map((n) => {
        const p = pos.get(n.id) ?? { x: 0, y: 0 };
        const s = sizeOf(n.id);
        return [n.id, { x: p.x, y: p.y, w: s.width, h: s.height }];
      }),
    );
    const svg = buildFlowSvg(r4.doc, rects, ["#3b82c4"], {});
    expect(svg).toContain("Top Callout");
    expect(svg).toContain("Callout Child 1");
    expect(svg).toContain("Nested Callout");

    // Interactive HTML5 export serializes recursive callout children & nested callouts
    const html = buildInteractiveHtml(r4.doc);
    expect(html).toContain("Top Callout");
    expect(html).toContain("Callout Child 1");
    expect(html).toContain("Nested Callout");
  });

  it("handles deep callout subtrees, left-side/below callouts, and unknown-id no-op guards cleanly", () => {
    const doc = baseDoc();
    expect(addCalloutToTarget(doc, "missing").doc).toBe(doc);
    expect(pasteCalloutToTarget(doc, "missing", { text: "x" }).doc).toBe(doc);
    expect(addChildInCallout(doc, "missing").doc).toBe(doc);
    expect(addSiblingInCallout(doc, "missing").doc).toBe(doc);
    expect(renameInCallout(doc, "missing", "x").doc).toBe(doc);
    expect(removeInCallout(doc, "missing").doc).toBe(doc);
    expect(toggleCollapseInCallout(doc, "missing").doc).toBe(doc);
    expect(moveCalloutById(doc, "missing", 1, 1).doc).toBe(doc);
    expect(setCalloutColorById(doc, "missing", "#f00").doc).toBe(doc);
    expect(reparentCalloutHost(doc, "missing", "a").doc).toBe(doc);
    expect(mutateCalloutTarget(doc, "missing", () => true).doc).toBe(doc);
    expect(moveSiblingInCallout(doc, "missing", "down").doc).toBe(doc);
    expect(indentInCallout(doc, "missing").doc).toBe(doc);
    expect(outdentInCallout(doc, "missing").doc).toBe(doc);

    // Rich callout with grandchildren, nested callout on child, left-side & below offsets
    const r1 = addCalloutToTarget(doc, "a", "Deep C", "#cf4d0c");
    const c1 = r1.selectId ?? "";
    const r2 = addChildInCallout(r1.doc, c1, "Sub A");
    const sA = r2.selectId ?? "";
    const r3 = addChildInCallout(r2.doc, sA, "Grand A1");
    const g1 = r3.selectId ?? "";
    const r4 = addChildInCallout(r3.doc, sA, "Grand A2");
    const g2 = r4.selectId ?? "";
    // Outdent grandchild up to sibling of Sub A, and toggle collapse on leaf vs branch
    expect(toggleCollapseInCallout(r4.doc, g1).doc).toBe(r4.doc);
    const sAFold = toggleCollapseInCallout(r4.doc, sA);
    expect(findNodeOrCalloutAsMapNode(sAFold.doc, sA)?.collapsed).toBe(true);
    const outG = outdentInCallout(r4.doc, g2);
    expect(findNodeOrCalloutAsMapNode(outG.doc, c1)?.children.map((x) => x.id)).toContain(g2);

    // Move callout below host + far horizontal stem geometry
    const belowDoc = moveCalloutById(r4.doc, c1, 180, 90).doc;
    const styled = mutateCalloutTarget(belowDoc, c1, (t) => {
      t.side = "left";
      t.note = "N";
      t.hyperlink = "https://example.com";
      t.tags = ["t1"];
      t.task = { priority: 1, progress: 0.5 };
      return true;
    }).doc;
    const pastedRich = pasteCalloutToTarget(
      styled,
      "b",
      styled.root.children[0].callouts?.[0] ?? { text: "x" },
    );
    expect(pastedRich.doc.root.children[1].callouts?.[0]).toMatchObject({
      side: "left",
      note: "N",
      hyperlink: "https://example.com",
      tags: ["t1"],
    });

    const proj = project(styled);
    const pos = computeLayout(proj.nodes, proj.edges, estimateSizeOf(proj.nodes), "freeform");
    expect(pos.get(c1)).toBeTruthy();
    expect(pos.get(g1)).toBeTruthy();

    // Callout on a left-side host inherits left growth direction (child sits to the left of callout)
    const leftDoc: MindMapDoc = {
      schemaVersion: 1,
      id: "left-co",
      title: "Central",
      root: {
        id: "r",
        topic: "Central",
        children: [{ id: "L", topic: "Left Main", side: "left", children: [] }],
      },
    };
    const lr1 = addCalloutToTarget(leftDoc, "L", "1");
    const lc1 = lr1.selectId ?? "";
    const lr2 = addChildInCallout(lr1.doc, lc1, "22");
    const ls1 = lr2.selectId ?? "";
    const leftProj = project(lr2.doc);
    const lcNode = leftProj.nodes.find((n) => n.id === lc1);
    expect(lcNode?.data.side).toBe("left");
    expect(lcNode?.data.tipLeft).toBe(true);
    const leftPos = computeLayout(
      leftProj.nodes,
      leftProj.edges,
      estimateSizeOf(leftProj.nodes),
      "side",
    );
    expect(leftPos.get(ls1)?.x ?? 0).toBeLessThan(leftPos.get(lc1)?.x ?? 0);

    // Far-horizontal + below calloutStem geometry in branchRender
    const farStem = branchRender(
      { cx: 100, cy: 100, w: 60, h: 30 },
      { cx: 280, cy: 180, w: 60, h: 26 },
      "right",
      { calloutStem: true, branchColor: "#cf4d0c" },
    );
    expect(farStem.stroke).toBe("#cf4d0c");
    const belowStem = branchRender(
      { cx: 100, cy: 100, w: 60, h: 30 },
      { cx: 110, cy: 180, w: 60, h: 26 },
      "bottom",
      { calloutStem: true, branchColor: "#cf4d0c" },
    );
    expect(belowStem.d).toContain("115"); // bottom edge of parent (100 + 30/2 = 115)
  });

  it("reserves exact headroom and lifts nested callouts with tall child subtrees so zero boxes overlap", () => {
    // Reproduces the exact nested callout stress case:
    // Main A (2 children) sits directly above Main B (1 child + Note1 -> Note2 -> 3 children,
    // where middle child itself hosts Note3 -> Note4, each with a child).
    const stressDoc: MindMapDoc = {
      schemaVersion: 1,
      id: "stress-co",
      title: "Central",
      root: {
        id: "r",
        topic: "Central",
        children: [
          {
            id: "a",
            topic: "a",
            side: "right",
            children: [
              { id: "a1", topic: "副主題", children: [] },
              { id: "a2", topic: "副主題", children: [] },
            ],
          },
          {
            id: "b",
            topic: "主要主題",
            side: "right",
            children: [{ id: "b1", topic: "副主題", children: [] }],
            callouts: [
              {
                id: "n1",
                text: "Note",
                dx: 0,
                dy: -22,
                callouts: [
                  {
                    id: "n2",
                    text: "Note",
                    dx: 0,
                    dy: -22,
                    children: [
                      { id: "s1", topic: "副主題", children: [] },
                      {
                        id: "s2",
                        topic: "副主題",
                        children: [{ id: "s2a", topic: "副主題", children: [] }],
                        callouts: [
                          {
                            id: "n3",
                            text: "Note",
                            dx: 0,
                            dy: -22,
                            children: [{ id: "n3a", topic: "副主題", children: [] }],
                            callouts: [
                              {
                                id: "n4",
                                text: "Note",
                                dx: 0,
                                dy: -22,
                                children: [{ id: "n4a", topic: "副主題", children: [] }],
                              },
                            ],
                          },
                        ],
                      },
                      { id: "s3", topic: "副主題", children: [] },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    };
    const proj = project(stressDoc);
    const sizeOf = estimateSizeOf(proj.nodes);
    const pos = computeLayout(proj.nodes, proj.edges, sizeOf, "side");

    // Verify ZERO pairwise bounding-box overlap across EVERY node in the entire map!
    const boxes = proj.nodes.map((n) => {
      const p = pos.get(n.id);
      const s = sizeOf(n.id);
      if (!p) throw new Error(`missing pos for ${n.id}`);
      return { id: n.id, x1: p.x, y1: p.y, x2: p.x + s.width, y2: p.y + s.height };
    });
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const A = boxes[i];
        const B = boxes[j];
        const overlapX = Math.min(A.x2, B.x2) - Math.max(A.x1, B.x1);
        const overlapY = Math.min(A.y2, B.y2) - Math.max(A.y1, B.y1);
        expect(
          overlapX > 0 && overlapY > 0,
          `overlap between ${A.id} and ${B.id} (${overlapX}x${overlapY})`,
        ).toBe(false);
      }
    }
  });

  it("P5-B2: supports relationships to/from Callout Topics, reverseLink, EdgeInspector titles, and HTML5 export", () => {
    const doc: MindMapDoc = {
      schemaVersion: 1,
      id: "rel-co",
      title: "Root",
      root: {
        id: "r",
        topic: "Root",
        children: [
          {
            id: "a",
            topic: "Alpha",
            callouts: [{ id: "co1", text: "Note", dx: 0, dy: -20 }],
            children: [],
          },
          { id: "b", topic: "Beta", children: [] },
        ],
      },
    };
    // Self-link & missing endpoint are no-ops
    expect(addLinkAny(doc, "co1", "co1").doc).toBe(doc);
    expect(addLinkAny(doc, "co1", "missing").doc).toBe(doc);
    // Link regular topic -> Callout root -> Callout subtopic
    const d1 = addLinkAny(doc, "b", "co1", "see callout").doc;
    expect(d1.links).toHaveLength(1);
    // Duplicate (from, to) is a no-op
    expect(addLinkAny(d1, "b", "co1").doc).toBe(d1);
    const linkId = d1.links?.[0]?.id ?? "";
    const resolved = resolveSelectedEdge(d1, linkId);
    expect(resolved?.fromTopic).toBe("Beta");
    expect(resolved?.toTopic).toBe("Note");
    // Reverse swaps from <-> to and negates explicit curve
    const curved: MindMapDoc = {
      ...d1,
      links: (d1.links ?? []).map((l) => ({ ...l, curve: 40 })),
    };
    const rev = reverseLink(curved, linkId).doc;
    expect(rev.links?.[0]).toMatchObject({ from: "co1", to: "b", curve: -40 });
    expect(reverseLink(curved, "nonexistent").doc).toBe(curved);
    // Interactive HTML5 export serializes relationships and mounts the map-rels-g layer
    const html = buildInteractiveHtml(rev);
    expect(html).toContain('id="map-rels-g"');
    expect(html).toContain('"relationships"');
    expect(html).toContain('"see callout"');

    // Dual cubic-Bezier handles (MindManager-style): set, reverse-swap, geometry, HTML5, reset
    const handled = setLinkHandles(rev, linkId, { x: 40, y: 80 }, { x: 120, y: -30 }).doc;
    expect(handled.links?.[0]).toMatchObject({
      c1: { x: 40, y: 80 },
      c2: { x: 120, y: -30 },
    });
    expect(handled.links?.[0]?.curve).toBeUndefined();
    const swapped = reverseLink(handled, linkId).doc;
    expect(swapped.links?.[0]).toMatchObject({
      c1: { x: 120, y: -30 },
      c2: { x: 40, y: 80 },
    });
    const bez = crosslinkBezier(10, 20, 210, 20, undefined, { x: 40, y: 80 }, { x: 120, y: -30 });
    expect(bez.c1x).toBe(50);
    expect(bez.c1y).toBe(100);
    expect(bez.c2x).toBe(330);
    expect(bez.c2y).toBe(-10);
    // Perimeter-sliding anchor: dragging source handle LEFT slides sx to the LEFT border (cx - w/2)
    const sBox = { cx: 100, cy: 100, w: 100, h: 40 };
    const tBox = { cx: 400, cy: 100, w: 100, h: 40 };
    const slid = crosslinkGeometry(sBox, tBox, undefined, { x: -160, y: 0 }, { x: 160, y: 0 });
    expect(slid.sx).toBe(50); // left border of sBox (100 - 50)
    expect(slid.tx).toBe(450); // right border of tBox (400 + 50)
    expect(slid.c1x).toBe(-60); // sBox.cx + (-160)
    expect(slid.c2x).toBe(560); // tBox.cx + 160
    expect(buildInteractiveHtml(handled)).toContain('"c1":{"x":40,"y":80}');
    const reset = setLinkStyle(handled, linkId, { curve: undefined }).doc;
    expect(reset.links?.[0]?.c1).toBeUndefined();
    expect(reset.links?.[0]?.c2).toBeUndefined();
  });

  it("P5-B3: expands subtree boundaries for new children and exports boundaries in interactive HTML5", () => {
    const doc: MindMapDoc = {
      schemaVersion: 1,
      id: "bnd-doc",
      title: "Root",
      root: {
        id: "r",
        topic: "Root",
        children: [
          {
            id: "a",
            topic: "Alpha",
            children: [{ id: "a1", topic: "A1", children: [] }],
          },
          { id: "b", topic: "Beta", children: [] },
        ],
      },
      boundaries: [
        {
          id: "b-sub",
          nodeIds: ["a", "a1"],
          label: "Scope A",
          color: "#3f9e6e",
          shape: "cloud",
          dash: "dashed",
        },
        { id: "b-leaf", nodeIds: ["a1", "b"], label: "Pair" },
      ],
    };
    const added = addChild(doc, "a", "A2");
    const expanded = expandBoundariesForNewChildren(doc, added, "a", [added.selectId ?? ""]);
    // b-sub enclosed "a" and all its prior children ("a1"), so it grows to include "A2"
    expect(expanded.doc.boundaries?.[0]?.nodeIds).toContain(added.selectId);
    // b-leaf did NOT enclose "a", so it stays unchanged
    expect(expanded.doc.boundaries?.[1]?.nodeIds).toEqual(["a1", "b"]);
    expect(collectSubtreeIds(expanded.doc.root.children)).toContain(added.selectId);
    // Interactive HTML5 serializes boundaries and mounts map-boundaries-g
    const html = buildInteractiveHtml(expanded.doc);
    expect(html).toContain('id="map-boundaries-g"');
    expect(html).toContain('"boundaries"');
    expect(html).toContain('"Scope A"');

    // Layout headroom: a cloud boundary on a sibling branch must clear the adjacent sibling node
    // (including BOUNDARY_PAD=16 + cloud scallop=10 + label tab=20) with zero overlap.
    const proj = project(expanded.doc);
    const sizeOf = estimateSizeOf(proj.nodes);
    const pos = computeLayout(proj.nodes, proj.edges, sizeOf, "right");
    const bPos = pos.get("b");
    const aPos = pos.get("a");
    const a1Pos = pos.get("a1");
    if (!bPos || !aPos || !a1Pos) throw new Error("missing positions");
    const scopeBottom =
      Math.max(aPos.y + sizeOf("a").height, a1Pos.y + sizeOf("a1").height) + 16 + 10;
    expect(bPos.y).toBeGreaterThan(scopeBottom);
  });

  it("P5-B4: supports multi-select groupSummaryNodes, subtree auto-expansion, curly-brace SVG, and HTML5 summaries", () => {
    const doc: MindMapDoc = {
      schemaVersion: 1,
      id: "p5-b4",
      title: "Root",
      root: {
        id: "r",
        topic: "Root",
        children: [
          {
            id: "a",
            topic: "Alpha",
            callouts: [{ id: "co1", text: "Side note", dx: 120, dy: -16 }],
            children: [{ id: "a1", topic: "A1", children: [] }],
          },
          { id: "b", topic: "Beta", children: [] },
        ],
      },
      summaries: [
        { id: "s-sub", nodeIds: ["a", "a1"], label: "Key takeaway", color: "#27852f" },
        { id: "s-leaf", nodeIds: ["a1", "b"], label: "Pair" },
      ],
    };
    // Multi-select grouping deduplicates IDs & skips nonexistent IDs; empty returns no-op
    expect(groupSummaryNodes(doc, ["ghost"]).doc).toBe(doc);
    const multi = groupSummaryNodes(doc, ["a", "b", "a", "co1", "ghost"]);
    expect(multi.doc.summaries).toHaveLength(3);
    expect(multi.doc.summaries?.[2]?.nodeIds).toEqual(["a", "b", "co1"]);

    // Adding a child under "a" auto-expands s-sub (which covered "a" + all prior children), not s-leaf
    const added = addChild(doc, "a", "A2");
    const expanded = expandSummariesForNewChildren(doc, added, "a", [added.selectId ?? ""]);
    expect(expanded.doc.summaries?.[0]?.nodeIds).toContain(added.selectId);
    expect(expanded.doc.summaries?.[1]?.nodeIds).toEqual(["a1", "b"]);

    // Curly-brace path helper produces valid single SVG path for both right ("}") and left ("{")
    const rightBrace = summaryBracketPath(100, 20, 14, 80, false);
    const leftBrace = summaryBracketPath(10, 20, 14, 80, true);
    expect(rightBrace).toMatch(/^M 100 20 Q .* 114 60 Q .* 100 100$/);
    expect(leftBrace).toMatch(/^M 24 20 Q .* 10 60 Q .* 24 100$/);

    // SVG export encloses attached Callouts inside the summary bracket span (x goes past co1)
    const rects = new Map([
      ["r", { x: 0, y: 0, w: 80, h: 36 }],
      ["a", { x: 140, y: 0, w: 80, h: 32 }],
      ["a1", { x: 260, y: 0, w: 60, h: 28 }],
      ["co1", { x: 340, y: -24, w: 90, h: 26 }],
    ]);
    const svg = buildFlowSvg(
      { ...doc, summaries: [{ id: "s1", nodeIds: ["a", "a1"], label: "Takeaway" }] },
      rects,
      ["#3f6fb0"],
      {
        "--main-bgcolor": "#ffffff",
        "--bgcolor": "#ffffff",
        "--color": "#111111",
        "--root-bgcolor": "#224466",
        "--root-color": "#ffffff",
        "--line-color": "#cbd5e1",
        "--selected": "#2563eb",
      },
    );
    // co1 right edge is 430 -> bracket left is 430 + 22 = 452 (well past a1's 320)
    expect(svg).toContain("M 452 ");
    expect(svg).toContain("Takeaway");

    // Interactive HTML5 serializes summaries and mounts map-summaries-g
    const html = buildInteractiveHtml(expanded.doc);
    expect(html).toContain('id="map-summaries-g"');
    expect(html).toContain('"summaries"');
    expect(html).toContain('"Key takeaway"');
  });

  it("P5-B5: supports spatial Floating Topics (click-anywhere, detachAt, flip side, reset pos, MMAP & HTML5)", () => {
    const base: MindMapDoc = {
      schemaVersion: 1,
      id: "p5-b5",
      title: "Root",
      root: {
        id: "r",
        topic: "Root",
        children: [
          {
            id: "a",
            topic: "Alpha",
            children: [{ id: "a1", topic: "A1", children: [] }],
          },
          { id: "b", topic: "Beta", children: [] },
        ],
      },
    };

    // 1. Click-anywhere floating topic creation pins rounded pos
    const created = addFloatingTopicAt(
      base,
      "Free Note",
      { x: 240.4, y: -120.6 },
      "https://example.com",
    );
    const fId = created.selectId ?? "";
    expect(created.doc.floatingTopics?.[0]?.pos).toEqual({ x: 240, y: -121 });
    expect(created.doc.floatingTopics?.[0]?.hyperlink).toBe("https://example.com");

    // 2. Shift+drag detach pins branch right at drop coordinates with subtree intact
    const detached = detachBranchAt(created.doc, "a", { x: -320.2, y: 180.7 }, detachBranch);
    const detachedA = detached.doc.floatingTopics?.find((f) => f.id === "a");
    expect(detachedA?.pos).toEqual({ x: -320, y: 181 });
    expect(detachedA?.children.map((c) => c.id)).toEqual(["a1"]);

    // 3. Toggle floating side (right -> left) and verify layout places child to the LEFT of pinned parent
    const flipped = toggleFloatingSide(detached.doc, "a");
    expect(flipped.doc.floatingTopics?.find((f) => f.id === "a")?.side).toBe("left");
    const proj = project(flipped.doc);
    const sizeOf = estimateSizeOf(proj.nodes);
    const pos = computeLayout(proj.nodes, proj.edges, sizeOf, "side");
    expect(pos.get("a")).toEqual({ x: -320, y: 181 });
    expect(pos.get(fId)).toEqual({ x: 240, y: -121 });
    expect(pos.get("a1")?.x ?? 0).toBeLessThan(pos.get("a")?.x ?? 0);

    // 4. Clearing pos returns floating topic to auto-stack below main map (no-op when already cleared)
    const cleared = clearFloatingPos(flipped.doc, fId);
    expect(cleared.doc.floatingTopics?.find((f) => f.id === fId)?.pos).toBeUndefined();
    expect(clearFloatingPos(cleared.doc, fId).doc).toBe(cleared.doc);
    const proj2 = project(cleared.doc);
    const pos2 = computeLayout(proj2.nodes, proj2.edges, estimateSizeOf(proj2.nodes), "side");
    expect(pos2.get(fId)?.y ?? 0).toBeGreaterThan(pos2.get("r")?.y ?? 0);

    // 5. MMAP round-trip preserves floating topic spatial coordinates via <ap:Offset CX/CY>
    const rt = parseMmap(toMmap(flipped.doc)).doc;
    const rtFree = rt.floatingTopics?.find((f) => f.topic === "Free Note");
    expect(rtFree?.pos).toBeDefined();
    expect(Math.abs((rtFree?.pos?.x ?? 0) - 240)).toBeLessThanOrEqual(2);
    expect(Math.abs((rtFree?.pos?.y ?? 0) - -121)).toBeLessThanOrEqual(2);

    // 6. Interactive HTML5 exports floating pos and side
    const html = buildInteractiveHtml(flipped.doc);
    expect(html).toContain('"floating"');
    expect(html).toContain('"pos":{"x":-320,"y":181}');
    expect(html).toContain('"side":"left"');

    // 7. Tree-mode live drag filter moves floating roots + their visible subtrees, blocks central-tree drags
    const liveNodes = [
      { id: "r", position: { x: 0, y: 0 }, measured: { width: 100, height: 40 } },
      { id: "a", position: { x: -320, y: 181 }, measured: { width: 80, height: 32 } },
      { id: "a1", position: { x: -460, y: 181 }, measured: { width: 60, height: 28 } },
    ];
    const filtered = filterTreePositionChanges(
      [
        { type: "select", id: "r" },
        { type: "position", id: "r", dragging: true, position: { x: 50, y: 50 } },
        { type: "position", id: "a", dragging: true, position: { x: -220, y: 231 } },
      ],
      flipped.doc.floatingTopics ?? [],
      liveNodes,
    );
    expect(filtered).toEqual([
      { type: "select", id: "r" },
      { type: "position", id: "a", dragging: true, position: { x: -220, y: 231 } },
      { type: "position", id: "a1", dragging: true, position: { x: -360, y: 231 } },
    ]);
    // Direct box hit-test matches only inside box bounds (no 84px proximity halo stealing open-space drops)
    expect(findDirectHitNode(liveNodes, 50, 20, new Set(["a", "a1"]))?.id).toBe("r");
    expect(findDirectHitNode(liveNodes, 150, 20, new Set(["a", "a1"]))).toBeUndefined();
  });

  it("P6-B1: supports extractNodeFormat, applyCopiedFormat, applyFormatToSameLevel, applyFormatToBranch, and dashed/dotted SVG + HTML5 borders", () => {
    const doc: MindMapDoc = {
      schemaVersion: 1,
      id: "p6-b1",
      title: "Root",
      root: {
        id: "r",
        topic: "Root",
        children: [
          {
            id: "a",
            topic: "Alpha",
            branchColor: "#e67e22",
            lineDash: "dashed",
            style: {
              background: "#fff7ed",
              border: "2px dashed #e67e22",
              fontWeight: "bold",
            },
            callouts: [{ id: "co1", text: "Warn", dx: 0, dy: -20 }],
            children: [
              { id: "a1", topic: "A1", children: [] },
              { id: "a2", topic: "A2", children: [] },
            ],
          },
          {
            id: "b",
            topic: "Beta",
            branchColor: "#2563eb",
            style: { border: "2px dotted #2563eb", shape: "diamond" },
            children: [{ id: "b1", topic: "B1", children: [] }],
          },
        ],
      },
    };

    // 1. Extract & paste format (including onto Callout)
    expect(extractNodeFormat(doc, "missing")).toBeNull();
    const fmt = extractNodeFormat(doc, "a");
    expect(fmt?.style?.border).toBe("2px dashed #e67e22");
    expect(fmt?.lineDash).toBe("dashed");
    const pasted = applyCopiedFormat(doc, ["b1", "co1"], fmt ?? {});
    expect(pasted.doc.root.children[1].children[0].style?.border).toBe("2px dashed #e67e22");
    expect(pasted.doc.root.children[1].children[0].branchColor).toBe("#e67e22");
    expect(pasted.doc.root.children[0].callouts?.[0]?.style?.fontWeight).toBe("bold");

    // Pasting a clean (empty) format clears overrides cleanly
    const cleared = applyCopiedFormat(pasted.doc, ["b1"], {});
    expect(cleared.doc.root.children[1].children[0].style).toBeUndefined();
    expect(cleared.doc.root.children[1].children[0].branchColor).toBeUndefined();

    // 2. Apply style to same level: copies style + lineDash to peer "b" while preserving "b"'s own branchColor
    const leveled = applyFormatToSameLevel(doc, "a");
    expect(leveled.doc.root.children[1].style?.border).toBe("2px dashed #e67e22");
    expect(leveled.doc.root.children[1].lineDash).toBe("dashed");
    expect(leveled.doc.root.children[1].branchColor).toBe("#2563eb");

    // 3. Apply style to branch: copies style + lineDash to all descendants a1 & a2
    const branched = applyFormatToBranch(doc, "a");
    expect(branched.doc.root.children[0].children[0].style?.background).toBe("#fff7ed");
    expect(branched.doc.root.children[0].children[1].lineDash).toBe("dashed");
    // Leaf node with no children is a no-op
    expect(applyFormatToBranch(doc, "a1").doc).toBe(doc);

    // 4. SVG export renders dashed & dotted node borders (both rect and geometric shape)
    const rects = new Map([
      ["r", { x: 0, y: 0, w: 80, h: 36 }],
      ["a", { x: 140, y: 0, w: 90, h: 32 }],
      ["b", { x: 140, y: 80, w: 90, h: 48 }],
    ]);
    const svg = buildFlowSvg(doc, rects, ["#e67e22", "#2563eb"], {
      "--main-bgcolor": "#ffffff",
      "--bgcolor": "#ffffff",
      "--color": "#111111",
      "--root-bgcolor": "#224466",
      "--root-color": "#ffffff",
      "--line-color": "#cbd5e1",
      "--selected": "#2563eb",
    });
    expect(svg).toContain('stroke="#e67e22" stroke-width="2" stroke-dasharray="6 4"');
    expect(svg).toContain('stroke="#2563eb" stroke-width="2" stroke-dasharray="2 4"');

    // 5. Interactive HTML5 exports border shorthand and engine parses dashed/dotted borders
    const html = buildInteractiveHtml(doc);
    expect(html).toContain('"border":"2px dashed #e67e22"');
    expect(html).toContain("rectAttrs['stroke-dasharray'] = bDash");
  });

  it("P6-B2: supports map-wide topic spacing (compact/normal/spacious) and MMAP topic style round-trip", () => {
    const doc: MindMapDoc = {
      schemaVersion: 1,
      id: "p6-b2",
      title: "Root",
      root: {
        id: "r",
        topic: "Root",
        style: {
          background: "#1e293b",
          border: "2px solid #f59e0b",
          color: "#ffffff",
          fontFamily: "Arial",
          fontSize: "18px",
          fontWeight: "bold",
          fontStyle: "italic",
          textDecoration: "underline line-through",
        },
        children: [
          { id: "a", topic: "Alpha", children: [] },
          { id: "b", topic: "Beta", children: [] },
        ],
      },
    };

    // 1. Topic spacing density scales column & sibling gaps monotonically: compact < normal < spacious
    const compactDoc = setTopicSpacing(doc, "compact").doc;
    const spaciousDoc = setTopicSpacing(doc, "spacious").doc;
    const normalDoc = setTopicSpacing(compactDoc, "normal").doc;
    expect(compactDoc.meta?.topicSpacing).toBe("compact");
    expect(spaciousDoc.meta?.topicSpacing).toBe("spacious");
    expect(normalDoc.meta?.topicSpacing).toBeUndefined();
    expect(setTopicSpacing(normalDoc, "normal").doc).toBe(normalDoc);

    const proj = project(doc);
    const sizeOf = estimateSizeOf(proj.nodes);
    const posCompact = computeLayout(proj.nodes, proj.edges, sizeOf, "right", "compact");
    const posNormal = computeLayout(proj.nodes, proj.edges, sizeOf, "right", "normal");
    const posSpacious = computeLayout(proj.nodes, proj.edges, sizeOf, "right", "spacious");
    const dx = (p: Map<string, { x: number; y: number }>) =>
      (p.get("a")?.x ?? 0) - (p.get("r")?.x ?? 0);
    const dy = (p: Map<string, { x: number; y: number }>) =>
      (p.get("b")?.y ?? 0) - (p.get("a")?.y ?? 0);
    expect(dx(posCompact)).toBeLessThan(dx(posNormal));
    expect(dx(posNormal)).toBeLessThan(dx(posSpacious));
    expect(dy(posCompact)).toBeLessThan(dy(posNormal));
    expect(dy(posNormal)).toBeLessThan(dy(posSpacious));

    // 2. MMAP topic styling round-trips fill, border colour, font family/size/weight/style/decoration
    const rt = parseMmap(toMmap(doc)).doc;
    expect(rt.root.style?.background).toBe("#1e293b");
    expect(rt.root.style?.border).toContain("#f59e0b");
    expect(rt.root.style?.color).toBe("#ffffff");
    expect(rt.root.style?.fontFamily).toBe("Arial");
    expect(rt.root.style?.fontSize).toBe("18px");
    expect(rt.root.style?.fontWeight).toBe("bold");
    expect(rt.root.style?.fontStyle).toBe("italic");
    expect(rt.root.style?.textDecoration).toBe("underline line-through");

    // 3. Branch lineDash cascades down its subtree (like branchColor) with explicit child override
    const branchDoc: MindMapDoc = {
      schemaVersion: 1,
      id: "p6-dash",
      title: "Root",
      root: {
        id: "r",
        topic: "Root",
        children: [
          {
            id: "a",
            topic: "Alpha",
            children: [
              {
                id: "a1",
                topic: "A1",
                children: [{ id: "a1x", topic: "A1X", children: [] }],
              },
              { id: "a2", topic: "A2", children: [] },
            ],
          },
          { id: "b", topic: "Beta", children: [] },
        ],
      },
      floatingTopics: [
        { id: "f", topic: "Float", children: [{ id: "f1", topic: "F1", children: [] }] },
      ],
    };
    const dashedA = setLineDash(branchDoc, "a", "dashed").doc;
    expect(effectiveLineDash(dashedA, "a")).toBe("dashed");
    expect(effectiveLineDash(dashedA, "a1")).toBe("dashed");
    expect(effectiveLineDash(dashedA, "a1x")).toBe("dashed");
    expect(effectiveLineDash(dashedA, "b")).toBeUndefined();
    const p1 = project(dashedA);
    expect(p1.edges.find((e) => e.id === "e:r:a")?.data?.dash).toBe("dashed");
    expect(p1.edges.find((e) => e.id === "e:a:a1")?.data?.dash).toBe("dashed");
    expect(p1.edges.find((e) => e.id === "e:a1:a1x")?.data?.dash).toBe("dashed");
    expect(p1.edges.find((e) => e.id === "e:r:b")?.data?.dash).toBeUndefined();

    // Child under dashed parent explicitly overrides back to solid (and cascades solid to a1x)
    const solidA1 = setLineDash(dashedA, "a1", "solid").doc;
    expect(solidA1.root.children[0].children[0].lineDash).toBe("solid");
    expect(effectiveLineDash(solidA1, "a1")).toBe("solid");
    expect(effectiveLineDash(solidA1, "a1x")).toBe("solid");
    const p2 = project(solidA1);
    expect(p2.edges.find((e) => e.id === "e:r:a")?.data?.dash).toBe("dashed");
    expect(p2.edges.find((e) => e.id === "e:a:a1")?.data?.dash).toBeUndefined();
    expect(p2.edges.find((e) => e.id === "e:a1:a1x")?.data?.dash).toBeUndefined();
    expect(p2.edges.find((e) => e.id === "e:a:a2")?.data?.dash).toBe("dashed");

    // Interactive HTML5 keeps explicit "solid" override so runtime inheritance matches canvas
    const dashHtml = buildInteractiveHtml(solidA1);
    expect(dashHtml).toContain('"lineDash":"dashed"');
    expect(dashHtml).toContain('"lineDash":"solid"');

    // Setting solid with no non-solid ancestor clears lineDash to undefined; root dash cascades to all
    const clearedA = setLineDash(dashedA, "a", "solid").doc;
    expect(clearedA.root.children[0].lineDash).toBeUndefined();
    const dottedRoot = setLineDash(branchDoc, "r", "dotted").doc;
    const pRoot = project(dottedRoot);
    expect(pRoot.edges.find((e) => e.id === "e:r:a")?.data?.dash).toBe("dotted");
    expect(pRoot.edges.find((e) => e.id === "e:r:b")?.data?.dash).toBe("dotted");
    expect(pRoot.edges.find((e) => e.id === "e:a:a1")?.data?.dash).toBe("dotted");

    // Floating topic subtree also cascades and resolves via effectiveLineDash
    const dashedFloat = setLineDash(branchDoc, "f", "dashed").doc;
    expect(effectiveLineDash(dashedFloat, "f1")).toBe("dashed");
    expect(effectiveLineDash(dashedFloat, "missing")).toBeUndefined();
    expect(project(dashedFloat).edges.find((e) => e.id === "e:f:f1")?.data?.dash).toBe("dashed");
    const solidF1 = setLineDash(dashedFloat, "f1", "solid").doc;
    expect(solidF1.floatingTopics?.[0].children[0].lineDash).toBe("solid");
  });

  it("P7-B1: supports topic image resize, placement, Callout images, SVG/MMAP/HTML5 export", () => {
    // 1x1 transparent PNG data URL
    const PNG_URL =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    expect(clampImageSize(1600, 800)).toEqual({ width: 800, height: 400 });
    expect(clampImageSize(400, 1600)).toEqual({ width: 200, height: 800 });
    expect(clampImageSize(10, 10)).toEqual({ width: 32, height: 16 });
    expect(scaleImageToWidth({ url: PNG_URL, width: 200, height: 100 }, 420)).toEqual({
      url: PNG_URL,
      width: 420,
      height: 210,
    });
    expect(scaleImageToWidth({ url: PNG_URL, width: 100, height: 300 }, 400)).toEqual({
      url: PNG_URL,
      width: 267,
      height: 800,
    });

    const doc: MindMapDoc = {
      schemaVersion: 1,
      id: "p7-b1",
      title: "Root",
      root: {
        id: "r",
        topic: "Root",
        children: [
          {
            id: "a",
            topic: "Alpha",
            callouts: [{ id: "co1", text: "Note", dx: 0, dy: -40 }],
            children: [],
          },
          { id: "b", topic: "Beta", children: [] },
        ],
      },
      floatingTopics: [{ id: "f", topic: "Float", children: [] }],
    };

    // Set, resize, and reposition image on main, floating, and Callout topics
    let cur = setImageAny(doc, "a", { url: PNG_URL, width: 200, height: 100 }).doc;
    cur = resizeImageAny(cur, "a", 420, 210).doc;
    expect(cur.root.children[0].image).toEqual({ url: PNG_URL, width: 420, height: 210 });
    expect(resizeImageAny(cur, "a", 420, 210).doc).toBe(cur); // no-op
    expect(resizeImageAny(cur, "b", 300, 150).doc).toBe(cur); // no image

    cur = setImagePositionAny(cur, "a", "left").doc;
    expect(cur.root.children[0].image?.position).toBe("left");
    expect(setImagePositionAny(cur, "a", "left").doc).toBe(cur); // no-op

    cur = setImageAny(cur, "co1", { url: PNG_URL, width: 160, height: 80 }).doc;
    cur = resizeImageAny(cur, "co1", 260, 130).doc;
    cur = setImagePositionAny(cur, "co1", "bottom").doc;
    expect(cur.root.children[0].callouts?.[0].image).toEqual({
      url: PNG_URL,
      width: 260,
      height: 130,
      position: "bottom",
    });

    cur = setImageAny(cur, "f", { url: PNG_URL, width: 180, height: 90 }).doc;
    cur = setImagePositionAny(cur, "f", "right").doc;
    expect(cur.floatingTopics?.[0].image?.position).toBe("right");

    // Layout estimate expands dynamically for enlarged images (both side and vertical placements)
    const projSide = project(cur);
    const szSide = estimateSizeOf(projSide.nodes)("a");
    expect(szSide.width).toBeGreaterThan(450);
    expect(szSide.height).toBeGreaterThanOrEqual(220);

    const curTop = setImagePositionAny(cur, "a", "top").doc;
    expect(curTop.root.children[0].image?.position).toBeUndefined();
    const szTop = estimateSizeOf(project(curTop).nodes)("a");
    expect(szTop.width).toBeGreaterThanOrEqual(444);
    expect(szTop.height).toBeGreaterThan(230);

    // SVG export honours >200x140 dimensions and placement without old clamp
    const rects = new Map([
      ["r", { x: 0, y: 0, w: 80, h: 36 }],
      ["a", { x: 140, y: 0, w: 540, h: 250 }],
      ["b", { x: 140, y: 280, w: 80, h: 36 }],
      ["co1", { x: 140, y: -180, w: 300, h: 180 }],
      ["f", { x: 500, y: 300, w: 300, h: 120 }],
    ]);
    const svg = buildFlowSvg(cur, rects, ["#e67e22", "#2563eb"], {
      "--main-bgcolor": "#ffffff",
      "--bgcolor": "#ffffff",
      "--color": "#111111",
      "--root-bgcolor": "#224466",
      "--root-color": "#ffffff",
      "--line-color": "#cbd5e1",
      "--selected": "#2563eb",
    });
    expect(svg).toContain('width="420" height="210"');
    expect(svg).toContain('width="260" height="130"');

    // Interactive HTML5 exports topic images with size and placement
    const html = buildInteractiveHtml(cur);
    expect(html).toContain('"width":420,"height":210,"position":"left"');

    // MMAP round-trip preserves enlarged 420x210 size (no 280px shrinkage)
    const rt = parseMmap(toMmap(cur)).doc;
    expect(rt.root.children[0].image?.width).toBe(420);
    expect(rt.root.children[0].image?.height).toBe(210);

    // Remove image cleanly
    const removed = setImageAny(cur, "a", undefined).doc;
    expect(removed.root.children[0].image).toBeUndefined();
  });

  it("P7-B2: supports attachments + multi-links across main/floating/Callouts, MMAP round-trip, and HTML5 export", () => {
    const ATT_URL = "data:text/plain;base64,SGVsbG8="; // "Hello"
    const doc: MindMapDoc = {
      schemaVersion: 1,
      id: "p7-b2",
      title: "Root",
      root: {
        id: "r",
        topic: "Root",
        children: [
          {
            id: "a",
            topic: "Alpha",
            hyperlink: "https://example.com/1",
            callouts: [{ id: "co1", text: "NoteBubble", dx: 0, dy: -40, note: "Callout memo" }],
            children: [],
          },
        ],
      },
      floatingTopics: [{ id: "f", topic: "Float", children: [] }],
    };

    // 1. Add & remove attachments on main, floating, and Callout topics
    let cur = addAttachmentAny(doc, "a", { name: "spec.txt", dataUrl: ATT_URL, size: 5 }).doc;
    cur = addAttachmentAny(cur, "co1", { name: "callout.txt", dataUrl: ATT_URL, size: 5 }).doc;
    cur = addAttachmentAny(cur, "f", { name: "float.txt", dataUrl: ATT_URL, size: 5 }).doc;
    expect(cur.root.children[0].attachments).toHaveLength(1);
    expect(cur.root.children[0].callouts?.[0].attachments).toHaveLength(1);
    expect(cur.floatingTopics?.[0].attachments).toHaveLength(1);
    expect(addAttachmentAny(cur, "missing", { name: "x", dataUrl: ATT_URL, size: 1 }).doc).toBe(
      cur,
    );

    // 2. Add & remove additional hyperlinks (rejects dangerous URLs and duplicates)
    cur = addHyperlinkAny(cur, "a", "https://example.com/2").doc;
    cur = addHyperlinkAny(cur, "a", "https://example.com/2").doc; // duplicate no-op
    cur = addHyperlinkAny(cur, "a", "javascript:alert(1)").doc; // blocked
    cur = addHyperlinkAny(cur, "co1", "https://example.com/callout-1").doc;
    cur = addHyperlinkAny(cur, "co1", "https://example.com/callout-2").doc;
    expect(cur.root.children[0].hyperlinks).toEqual(["https://example.com/2"]);
    expect(cur.root.children[0].callouts?.[0].hyperlinks).toEqual([
      "https://example.com/callout-1",
      "https://example.com/callout-2",
    ]);

    // 3. MMAP round-trip preserves attachments AND multiple hyperlinks on main, floating, and Callouts
    const rt = parseMmap(toMmap(cur)).doc;
    expect(rt.root.children[0].attachments?.[0].name).toBe("spec.txt");
    expect(rt.root.children[0].attachments?.[0].size).toBe(5);
    expect(rt.root.children[0].hyperlink).toBe("https://example.com/1");
    expect(rt.root.children[0].hyperlinks).toEqual(["https://example.com/2"]);
    expect(rt.root.children[0].callouts?.[0].attachments?.[0].name).toBe("callout.txt");
    expect(rt.root.children[0].callouts?.[0].hyperlink).toBe("https://example.com/callout-1");
    expect(rt.root.children[0].callouts?.[0].hyperlinks).toEqual(["https://example.com/callout-2"]);
    expect(rt.floatingTopics?.[0].attachments?.[0].name).toBe("float.txt");

    // 4. Interactive HTML5 exports attachments and Callout metadata (note, links, attachments)
    const html = buildInteractiveHtml(cur);
    expect(html).toContain('"name":"spec.txt"');
    expect(html).toContain('"name":"callout.txt"');
    expect(html).toContain('"note":"Callout memo"');
    expect(html).toContain("inspector-attachments");
    expect(html).toContain("inspector-image");

    // 5. Remove attachments & additional hyperlinks cleanly
    const r1 = removeAttachmentAny(cur, "a", 0).doc;
    expect(r1.root.children[0].attachments).toBeUndefined();
    expect(removeAttachmentAny(cur, "a", 9).doc).toBe(cur);
    const r2 = removeAttachmentAny(cur, "co1", 0).doc;
    expect(r2.root.children[0].callouts?.[0].attachments).toBeUndefined();
    expect(removeAttachmentAny(cur, "co1", 9).doc).toBe(cur);
    const r3 = removeHyperlinkAny(cur, "a", 0).doc;
    expect(r3.root.children[0].hyperlinks).toBeUndefined();
    expect(removeHyperlinkAny(cur, "a", 9).doc).toBe(cur);
    const r4 = removeHyperlinkAny(cur, "co1", 0).doc;
    expect(r4.root.children[0].callouts?.[0].hyperlinks).toEqual(["https://example.com/callout-2"]);
  });

  it("P7-B3: cycles grouped markers, enforces Callout single-select exclusivity, and bulk-toggles markers/tags across Callouts", () => {
    // 1. cycleMarkerInList cycles Status / Vote / Mood and drops after the last; free markers untouched
    expect(cycleMarkerInList(["⭐", "🔴"], "🔴")).toEqual(["⭐", "🟡"]);
    expect(cycleMarkerInList(["⭐", "🟣"], "🟣")).toEqual(["⭐"]);
    expect(cycleMarkerInList(["👍"], "👍")).toEqual(["👎"]);
    expect(cycleMarkerInList(["👎"], "👎")).toEqual([]);
    expect(cycleMarkerInList(["⭐"], "⭐")).toEqual(["⭐"]);

    const doc: MindMapDoc = {
      schemaVersion: 1,
      id: "p7-b3",
      title: "Root",
      root: {
        id: "r",
        topic: "Root",
        children: [
          {
            id: "a",
            topic: "Alpha",
            icons: ["🔴"],
            tags: ["backend"],
            callouts: [
              { id: "co1", text: "Note", dx: 0, dy: -40, icons: ["🔴"], tags: ["review"] },
            ],
            children: [],
          },
        ],
      },
      floatingTopics: [{ id: "f", topic: "Float", tags: ["ops"], children: [] }],
    };

    // 2. Callout single-select exclusivity: toggling 🟢 replaces 🔴 instead of stacking both
    const coSwapped = toggleMarkerAny(doc, "co1", "🟢").doc;
    expect(coSwapped.root.children[0].callouts?.[0].icons).toEqual(["🟢"]);

    // 3. cycleMarkerAny steps grouped markers on main & Callout topics
    const cycMain = cycleMarkerAny(doc, "a", "🔴").doc;
    expect(cycMain.root.children[0].icons).toEqual(["🟡"]);
    const cycCo = cycleMarkerAny(doc, "co1", "🔴").doc;
    expect(cycCo.root.children[0].callouts?.[0].icons).toEqual(["🟡"]);
    expect(cycleMarkerAny(doc, "a", "⭐").doc).toBe(doc); // free marker no-op

    // 4. Tri-state bulk marker & tag toggle across main + floating + Callout
    const b1 = bulkToggleIconAny(doc, ["a", "co1", "f"], "🟢").doc;
    expect(b1.root.children[0].icons).toEqual(["🟢"]);
    expect(b1.root.children[0].callouts?.[0].icons).toEqual(["🟢"]);
    expect(b1.floatingTopics?.[0].icons).toEqual(["🟢"]);
    const b2 = bulkToggleIconAny(b1, ["a", "co1", "f"], "🟢").doc;
    expect(b2.root.children[0].icons).toBeUndefined();
    expect(b2.root.children[0].callouts?.[0].icons).toBeUndefined();
    expect(b2.floatingTopics?.[0].icons).toBeUndefined();

    const t1 = bulkToggleTagAny(doc, ["a", "co1", "f"], "urgent").doc;
    expect(t1.root.children[0].tags).toEqual(["backend", "urgent"]);
    expect(t1.root.children[0].callouts?.[0].tags).toEqual(["review", "urgent"]);
    expect(t1.floatingTopics?.[0].tags).toEqual(["ops", "urgent"]);
    const t2 = bulkToggleTagAny(t1, ["a", "co1", "f"], "URGENT").doc;
    expect(t2.root.children[0].tags).toEqual(["backend"]);
    expect(t2.root.children[0].callouts?.[0].tags).toEqual(["review"]);
    expect(t2.floatingTopics?.[0].tags).toEqual(["ops"]);

    // 5. collectAllTags gathers tags from central tree, floating topics, and Callouts
    expect(collectAllTags(doc).sort()).toEqual(["backend", "ops", "review"]);
  });

  it("P8-B1: edits duration & resources across Callouts, round-trips MMAP Duration, and includes Callouts in shiftDates/Agenda/Filter", () => {
    const doc: MindMapDoc = {
      schemaVersion: 1,
      id: "p8-b1",
      title: "Project",
      root: {
        id: "r",
        topic: "Project",
        children: [
          {
            id: "a",
            topic: "Design",
            task: { start: "2026-07-01", due: "2026-07-05", progress: 0.5 },
            callouts: [
              {
                id: "co1",
                text: "Legal review",
                dx: 0,
                dy: -40,
                task: { due: "2026-07-03", progress: 0, priority: 1 },
                children: [
                  {
                    id: "co1-sub",
                    topic: "Sign contract",
                    task: { due: "2026-07-06", progress: 0 },
                    children: [],
                  },
                ],
              },
            ],
            children: [],
          },
        ],
      },
      floatingTopics: [
        {
          id: "f",
          topic: "Milestone",
          task: { due: "2026-07-10" },
          children: [],
        },
      ],
    };

    // 1. Duration & Resources ops across main, floating, and Callout topics (with normalization + cleanup)
    let cur = setDurationAny(doc, "a", 3.56).doc;
    expect(cur.root.children[0].task?.durationDays).toBe(3.6);
    cur = setDurationAny(cur, "co1", 2).doc;
    expect(cur.root.children[0].callouts?.[0].task?.durationDays).toBe(2);
    cur = setResourcesAny(cur, "a", [" Alice ", "Bob", "alice", ""]).doc;
    expect(cur.root.children[0].task?.resources).toEqual(["Alice", "Bob"]);
    cur = setResourcesAny(cur, "co1", ["Carol"]).doc;
    expect(cur.root.children[0].callouts?.[0].task?.resources).toEqual(["Carol"]);
    cur = setIconsAny(cur, "co1", ["🟢"]).doc;
    expect(cur.root.children[0].callouts?.[0].icons).toEqual(["🟢"]);
    // Clearing duration & resources prunes empty task objects cleanly
    const bare = setDurationAny(
      setResourcesAny(
        setDurationAny(
          {
            ...doc,
            root: { id: "r", topic: "R", children: [{ id: "x", topic: "X", children: [] }] },
          },
          "x",
          5,
        ).doc,
        "x",
        ["Dev"],
      ).doc,
      "x",
      undefined,
    ).doc;
    const pruned = setResourcesAny(bare, "x", []).doc;
    expect(pruned.root.children[0].task).toBeUndefined();

    // 2. MMAP round-trip preserves Duration + Resources on both main topics and Callouts
    const rt = parseMmap(toMmap(cur)).doc;
    expect(rt.root.children[0].task?.durationDays).toBe(3.6);
    expect(rt.root.children[0].task?.resources).toEqual(["Alice", "Bob"]);
    expect(rt.root.children[0].callouts?.[0].task?.durationDays).toBe(2);
    expect(rt.root.children[0].callouts?.[0].task?.resources).toEqual(["Carol"]);

    // 3. shiftDatesAny shifts main, floating, Callout root, AND Callout child tasks
    const shiftedAll = shiftDatesAny(cur, 2).doc;
    expect(shiftedAll.root.children[0].task?.start).toBe("2026-07-03");
    expect(shiftedAll.root.children[0].task?.due).toBe("2026-07-07");
    expect(shiftedAll.root.children[0].callouts?.[0].task?.due).toBe("2026-07-05");
    expect(shiftedAll.root.children[0].callouts?.[0].children?.[0].task?.due).toBe("2026-07-08");
    expect(shiftedAll.floatingTopics?.[0].task?.due).toBe("2026-07-12");
    // Scoped shift on Callout root shifts only that Callout subtree
    const shiftedCo = shiftDatesAny(cur, -1, "co1").doc;
    expect(shiftedCo.root.children[0].task?.due).toBe("2026-07-05"); // host unchanged
    expect(shiftedCo.root.children[0].callouts?.[0].task?.due).toBe("2026-07-02");
    expect(shiftedCo.root.children[0].callouts?.[0].children?.[0].task?.due).toBe("2026-07-05");
    expect(shiftDatesAny(cur, 0).doc).toBe(cur);

    // 4. Agenda & Power Filter include Callout tasks and light host ancestors
    const buckets = agendaBuckets(cur, "2026-07-04");
    expect(buckets.overdue.map((x) => x.id)).toContain("co1");
    expect(buckets.thisWeek.map((x) => x.id)).toEqual(["a", "co1-sub", "f"]);

    const filt = filterResult(cur, { text: "", markers: [], tags: [], priority: 1 }, "2026-07-04");
    expect(filt.matches).toBe(1);
    expect([...filt.lit].sort()).toEqual(["a", "co1", "r"]);
  });
});
