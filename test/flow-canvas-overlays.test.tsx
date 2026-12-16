// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CoachMark, DragGhost, DropPreview } from "../src/mindmap/flow/CanvasOverlays";

// The rendered overlays use NodeToolbar/MiniMap/ViewportPortal (a live ReactFlow store), so they're
// exercised by the flowmindmap smoke suite (coachmark + minimap cases). Here we pin the cheap guards
// that run first.

describe("CanvasOverlays guards", () => {
  it("CoachMark renders nothing while hidden", () => {
    const { container } = render(<CoachMark show={false} rootId="r" />);
    expect(container.firstChild).toBeNull();
  });

  it("DropPreview renders nothing without an active preview", () => {
    const { container } = render(<DropPreview preview={null} nodes={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("DragGhost renders nothing when not dragging", () => {
    const { container } = render(<DragGhost ghost={null} />);
    expect(container.firstChild).toBeNull();
  });
});
