import { describe, expect, it } from "vitest";
import {
  GRIP_BELOW_CENTER,
  GRIP_BELOW_TOGGLE_CENTER,
  collapseToggleBottomPx,
  relateGripRectPx,
  relateGripTopCss,
} from "../src/mindmap/flow/relateGripGeometry";

// Permanent clearance test for the node's outward edge (right for a right-growing branch, left for a
// left-growing one; grip + collapse toggle mirror together via tipLeft). With the collapse toggle
// centred directly on the outgoing branch junction (50%, 18px tall), the grip sits below it so the
// two controls never overlap at any node height.

describe("relate-grip vs collapse-toggle clearance", () => {
  // Representative node heights: single-line (~28px) up to a tall multi-line/chips node.
  const HEIGHTS = [28, 30, 32, 36, 40, 48, 56, 66, 100];

  it("the grip clears the centred same-edge collapse toggle at every node height", () => {
    for (const h of HEIGHTS) {
      const grip = relateGripRectPx(h, /* sameEdgeToggle */ true);
      const toggleBottom = collapseToggleBottomPx(h);
      expect(
        grip.top,
        `h=${h}: grip.top ${grip.top} must be ≥ toggle.bottom ${toggleBottom}`,
      ).toBeGreaterThanOrEqual(toggleBottom);
    }
  });

  it("without a same-edge toggle the grip keeps its standard below-centre offset", () => {
    for (const h of HEIGHTS) {
      const grip = relateGripRectPx(h, /* sameEdgeToggle */ false);
      // top point = 50% + 16; element top = that − 8 (translateY(-50%)).
      expect(grip.top).toBeCloseTo(0.5 * h + GRIP_BELOW_CENTER - 8, 5);
    }
  });

  it("emits the expected calc(50% + offset) CSS with and without a same-edge toggle", () => {
    expect(relateGripTopCss(false)).toBe(`calc(50% + ${GRIP_BELOW_CENTER}px)`);
    expect(relateGripTopCss(true)).toBe(`calc(50% + ${GRIP_BELOW_TOGGLE_CENTER}px)`);
  });
});
