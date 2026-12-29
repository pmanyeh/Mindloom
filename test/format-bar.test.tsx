// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import FormatBar from "../src/components/FormatBar";
import {
  RESET_STYLE_PATCH,
  hasDecoration,
  stepFontSize,
  toggleDecoration,
} from "../src/styleHelpers";

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

describe("styleHelpers", () => {
  it("toggles underline and line-through independently", () => {
    const u = toggleDecoration(undefined, "underline");
    expect(u).toBe("underline");
    const both = toggleDecoration(u, "line-through");
    expect(hasDecoration(both, "underline")).toBe(true);
    expect(hasDecoration(both, "line-through")).toBe(true);
    expect(toggleDecoration(both, "underline")).toBe("line-through");
    expect(toggleDecoration("line-through", "line-through")).toBe("");
  });

  it("steps font sizes smoothly up and down through presets", () => {
    expect(stepFontSize(undefined, 1)).toBe("16px");
    expect(stepFontSize(undefined, -1)).toBe("13px");
    expect(stepFontSize("16px", 1)).toBe("18px");
    expect(stepFontSize("10px", -1)).toBe("10px");
    expect(stepFontSize("36px", 1)).toBe("36px");
  });
});

describe("FormatBar (docked MindManager-style format toolbar)", () => {
  it("disables style controls when no topic is selected", () => {
    render(
      <FormatBar
        hasSelection={false}
        onStyle={vi.fn()}
        onBranchColor={vi.fn()}
        infoOpen={false}
        onToggleInfo={vi.fn()}
      />,
    );
    expect((screen.getByRole("button", { name: "Bold" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Italic" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("applies whole-topic styles (B / I / U / S / size / shape / reset) when a topic is selected", () => {
    const onStyle = vi.fn();
    const onBranchColor = vi.fn();
    const onToggleInfo = vi.fn();
    render(
      <FormatBar
        hasSelection
        style={{ fontWeight: "bold", fontSize: "14px", textDecoration: "underline" }}
        branchColor="#3f6fb0"
        onStyle={onStyle}
        onBranchColor={onBranchColor}
        infoOpen={false}
        onToggleInfo={onToggleInfo}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    expect(onStyle).toHaveBeenCalledWith({ fontWeight: "" });
    fireEvent.click(screen.getByRole("button", { name: "Italic" }));
    expect(onStyle).toHaveBeenCalledWith({ fontStyle: "italic" });
    fireEvent.click(screen.getByRole("button", { name: "Strikethrough" }));
    expect(onStyle).toHaveBeenCalledWith({ textDecoration: "underline line-through" });
    fireEvent.click(screen.getByRole("button", { name: "Increase font size" }));
    expect(onStyle).toHaveBeenCalledWith({ fontSize: "16px" });
    fireEvent.change(screen.getByRole("combobox", { name: "Shape" }), {
      target: { value: "diamond" },
    });
    expect(onStyle).toHaveBeenCalledWith({ shape: "diamond" });
    fireEvent.click(screen.getByRole("button", { name: "Reset style" }));
    expect(onStyle).toHaveBeenCalledWith(RESET_STYLE_PATCH);
    fireEvent.click(screen.getByRole("button", { name: "Topic info" }));
    expect(onToggleInfo).toHaveBeenCalledTimes(1);
  });

  it("formats selected text in-place without blurring when an inline topic editor is active", () => {
    const ed = document.createElement("span");
    ed.setAttribute("contenteditable", "true");
    ed.setAttribute("data-mm-inline-edit", "true");
    ed.textContent = "Hello World";
    document.body.appendChild(ed);
    ed.focus();
    const range = document.createRange();
    range.setStart(ed.firstChild as Text, 0);
    range.setEnd(ed.firstChild as Text, 5);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);

    const onStyle = vi.fn();
    render(
      <FormatBar
        hasSelection
        onStyle={onStyle}
        onBranchColor={vi.fn()}
        infoOpen={false}
        onToggleInfo={vi.fn()}
      />,
    );
    const boldBtn = screen.getByRole("button", { name: "Bold" });
    const md = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    boldBtn.dispatchEvent(md);
    expect(md.defaultPrevented).toBe(true); // keeps editor focus
    fireEvent.click(boldBtn);
    expect(onStyle).not.toHaveBeenCalled();
    expect(ed.innerHTML).toContain("<b>Hello</b>");
  });

  it("wires border line style (dashed/dotted/clear), Format Painter (once & locked), and Apply to level", () => {
    const onStyle = vi.fn();
    const onLineDash = vi.fn();
    const onTopicSpacing = vi.fn();
    const onFormatPainter = vi.fn();
    const onApplyStyleToLevel = vi.fn();
    render(
      <FormatBar
        hasSelection
        style={{ border: "2px dashed #e67e22" }}
        branchColor="#e67e22"
        lineDash="dashed"
        topicSpacing="compact"
        onStyle={onStyle}
        onBranchColor={vi.fn()}
        onLineDash={onLineDash}
        onTopicSpacing={onTopicSpacing}
        formatPainterMode="locked"
        onFormatPainter={onFormatPainter}
        onApplyStyleToLevel={onApplyStyleToLevel}
        infoOpen={false}
        onToggleInfo={vi.fn()}
      />,
    );
    const borderSelect = screen.getByRole("combobox", { name: "Border line style" });
    fireEvent.change(borderSelect, { target: { value: "dotted" } });
    expect(onStyle).toHaveBeenCalledWith({ border: "2px dotted #e67e22" });
    fireEvent.change(borderSelect, { target: { value: "" } });
    expect(onStyle).toHaveBeenCalledWith({ border: "" });

    fireEvent.change(screen.getByRole("combobox", { name: "Branch connector line style" }), {
      target: { value: "dotted" },
    });
    expect(onLineDash).toHaveBeenCalledWith("dotted");

    fireEvent.change(screen.getByRole("combobox", { name: "Topic spacing" }), {
      target: { value: "spacious" },
    });
    expect(onTopicSpacing).toHaveBeenCalledWith("spacious");

    const painterBtn = screen.getByRole("button", { name: "Format Painter" });
    fireEvent.click(painterBtn);
    expect(onFormatPainter).toHaveBeenCalledWith(false);
    fireEvent.doubleClick(painterBtn);
    expect(onFormatPainter).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: "Apply style to same level" }));
    expect(onApplyStyleToLevel).toHaveBeenCalledTimes(1);
  });
});
