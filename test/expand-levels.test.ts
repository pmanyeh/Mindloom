import { describe, expect, it } from "vitest";
import {
  branchDepthInfo,
  collapseBranchDeep,
  expandBranchToLevel,
  expandNextLevel,
} from "../src/mindmap/flow/expandLevels";
import { findAnyNode } from "../src/mindmap/flow/ops";
import type { MindMapDoc } from "../src/model/types";

const deepDoc = (): MindMapDoc => ({
  schemaVersion: 1,
  id: "deep",
  title: "Root",
  root: {
    id: "r",
    topic: "Root",
    children: [
      {
        id: "a",
        topic: "A",
        children: [
          {
            id: "a1",
            topic: "A1",
            children: [
              {
                id: "a1i",
                topic: "A1i",
                children: [{ id: "a1ix", topic: "Leaf", children: [] }],
              },
            ],
          },
          { id: "a2", topic: "A2 leaf", children: [] },
        ],
      },
      {
        id: "b",
        topic: "B",
        children: [{ id: "b1", topic: "B1", children: [] }],
      },
    ],
  },
  floatingTopics: [
    {
      id: "f",
      topic: "Float",
      children: [{ id: "f1", topic: "F1", children: [{ id: "f1a", topic: "F1a", children: [] }] }],
    },
  ],
});

const folded = (doc: MindMapDoc, id: string) => Boolean(findAnyNode(doc, id)?.collapsed);

describe("expandLevels", () => {
  it("computes descendant count and maximum relative depth", () => {
    const d = deepDoc();
    expect(branchDepthInfo(d.root)).toEqual({ maxDepth: 4, descendants: 7 });
    const a = findAnyNode(d, "a");
    if (!a) throw new Error("missing a");
    expect(branchDepthInfo(a)).toEqual({ maxDepth: 3, descendants: 4 });
    const leaf = findAnyNode(d, "a2");
    if (!leaf) throw new Error("missing leaf");
    expect(branchDepthInfo(leaf)).toEqual({ maxDepth: 0, descendants: 0 });
  });

  it("sets exact visible levels below a selected node (0, 1, 2, Infinity) without touching sibling branches", () => {
    const d0 = deepDoc();
    // Show 1 level below A → A open, A1 collapsed (has children), leaf A2 untouched, sibling B untouched.
    const d1 = expandBranchToLevel(d0, "a", 1).doc;
    expect(folded(d1, "a")).toBe(false);
    expect(folded(d1, "a1")).toBe(true);
    expect(folded(d1, "a2")).toBe(false);
    expect(folded(d1, "b")).toBe(false);
    // Repeating the same level returns the exact same doc reference (no-op for Undo).
    expect(expandBranchToLevel(d1, "a", 1).doc).toBe(d1);

    // Show 2 levels below A → A and A1 open, A1i collapsed.
    const d2 = expandBranchToLevel(d1, "a", 2).doc;
    expect(folded(d2, "a")).toBe(false);
    expect(folded(d2, "a1")).toBe(false);
    expect(folded(d2, "a1i")).toBe(true);

    // Level 0 collapses ONLY A (leaving A1i's inner fold intact).
    const dZero = expandBranchToLevel(d2, "a", 0).doc;
    expect(folded(dZero, "a")).toBe(true);
    expect(folded(dZero, "a1")).toBe(false);
    expect(folded(dZero, "a1i")).toBe(true);

    // Infinity expands every descendant under A.
    const dAll = expandBranchToLevel(dZero, "a", Number.POSITIVE_INFINITY).doc;
    expect(folded(dAll, "a")).toBe(false);
    expect(folded(dAll, "a1")).toBe(false);
    expect(folded(dAll, "a1i")).toBe(false);
  });

  it("collapseBranchDeep collapses the target and all nested subtopic parents, and expandNextLevel steps down one level at a time", () => {
    const d = deepDoc();
    const collapsed = collapseBranchDeep(d, "a").doc;
    expect(folded(collapsed, "a")).toBe(true);
    expect(folded(collapsed, "a1")).toBe(true);
    expect(folded(collapsed, "a1i")).toBe(true);
    expect(folded(collapsed, "b")).toBe(false); // outside A's subtree
    expect(collapseBranchDeep(collapsed, "a").doc).toBe(collapsed); // idempotent no-op

    // Step 1: opens A, keeps A1 folded.
    const s1 = expandNextLevel(collapsed, "a").doc;
    expect(folded(s1, "a")).toBe(false);
    expect(folded(s1, "a1")).toBe(true);
    expect(folded(s1, "a1i")).toBe(true);

    // Step 2: opens A1, keeps A1i folded.
    const s2 = expandNextLevel(s1, "a").doc;
    expect(folded(s2, "a1")).toBe(false);
    expect(folded(s2, "a1i")).toBe(true);

    // Step 3: opens A1i.
    const s3 = expandNextLevel(s2, "a").doc;
    expect(folded(s3, "a1i")).toBe(false);

    // Step 4: already fully expanded → no-op.
    expect(expandNextLevel(s3, "a").doc).toBe(s3);
  });

  it("works on floating topics and is a no-op on leaves or unknown ids", () => {
    const d = deepDoc();
    const dFloat = expandBranchToLevel(d, "f", 1).doc;
    expect(folded(dFloat, "f")).toBe(false);
    expect(folded(dFloat, "f1")).toBe(true);
    expect(expandBranchToLevel(d, "a2", 1).doc).toBe(d);
    expect(expandBranchToLevel(d, "missing", 1).doc).toBe(d);
    expect(expandNextLevel(d, "a2").doc).toBe(d);
    expect(collapseBranchDeep(d, "a2").doc).toBe(d);
  });
});
