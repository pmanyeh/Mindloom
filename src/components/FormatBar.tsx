import { type MouseEvent as ReactMouseEvent, useEffect, useRef } from "react";
import { t } from "../i18n/registry";
import "../mindmap/flow/messages";
import type { NodeShape, NodeStyle, TopicSpacing } from "../model/types";
import { type InlineTag, applyColor, toggleInline } from "../richTextCommands";
import {
  FONT_SIZES,
  QUICK_TEXT_COLORS,
  RESET_STYLE_PATCH,
  activeInlineEditor,
  hasDecoration,
  parseFontSizePx,
  stepFontSize,
  toggleDecoration,
} from "../styleHelpers";

const hexOr = (v: string | undefined, fallback: string) =>
  v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;

const borderHex = (border: string | undefined): string | undefined =>
  border?.match(/#[0-9a-fA-F]{6}/)?.[0];

const borderLineStyle = (border: string | undefined): "solid" | "dashed" | "dotted" =>
  border?.includes("dashed") ? "dashed" : border?.includes("dotted") ? "dotted" : "solid";

const SHAPE_OPTIONS: readonly { value: string; labelKey: Parameters<typeof t>[0] }[] = [
  { value: "", labelKey: "panel.shape" },
  { value: "box", labelKey: "panel.box" },
  { value: "rounded", labelKey: "panel.rounded" },
  { value: "pill", labelKey: "panel.pill" },
  { value: "diamond", labelKey: "panel.shape.diamond" },
  { value: "ellipse", labelKey: "panel.shape.oval" },
  { value: "parallelogram", labelKey: "panel.shape.parallelogram" },
  { value: "hexagon", labelKey: "panel.shape.hexagon" },
  { value: "cylinder", labelKey: "panel.shape.cylinder" },
  { value: "trapezoid", labelKey: "panel.shape.trapezoid" },
  { value: "octagon", labelKey: "panel.shape.octagon" },
  { value: "document", labelKey: "panel.shape.document" },
  { value: "callout", labelKey: "panel.shape.callout" },
  { value: "star", labelKey: "panel.shape.star" },
  { value: "cloud", labelKey: "panel.shape.cloud" },
];

export interface FormatBarProps {
  /** Whether at least one topic is currently selected. */
  hasSelection: boolean;
  /** Single-selected topic's style (undefined when bulk-selecting or nothing selected). */
  style?: NodeStyle;
  /** Single-selected topic's branch colour (for the branch connector picker). */
  branchColor?: string;
  /** Single-selected topic's incoming branch line style ("solid" | "dashed" | "dotted"). */
  lineDash?: "solid" | "dashed" | "dotted";
  /** Map-wide topic spacing density. */
  topicSpacing?: TopicSpacing;
  onStyle: (patch: Partial<NodeStyle>) => void;
  onBranchColor: (color: string) => void;
  onLineDash?: (dash: "solid" | "dashed" | "dotted") => void;
  onTopicSpacing?: (spacing: TopicSpacing) => void;
  /** Active Format Painter state ("off" | "once" | "locked"). */
  formatPainterMode?: "off" | "once" | "locked";
  /** Single-click = paint once; double-click = lock for multiple clicks. */
  onFormatPainter?: (locked: boolean) => void;
  /** Apply the selected topic's style to all peer topics at the same hierarchy level. */
  onApplyStyleToLevel?: () => void;
  /** Open/toggle the right-hand Topic Info inspector for advanced style & metadata controls. */
  infoOpen: boolean;
  onToggleInfo: () => void;
}

/** Uncontrolled-while-focused `<input type="color">` so rAF-coalesced state updates never fight
 *  Chromium's live native ColorChooser popup (mutating `input.value` mid-drag or leaving focus
 *  stuck after closing can lock Chromium's picker so subsequent clicks fail to reopen it). */
function ColorSwatchInput({
  glyph,
  glyphBold,
  title,
  value,
  disabled,
  ariaLabel,
  onPick,
}: {
  glyph: string;
  glyphBold?: boolean;
  title: string;
  value: string;
  disabled: boolean;
  ariaLabel: string;
  onPick: (hex: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el && el.value !== value) el.value = value;
  }, [value]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Native `change` fires once when the browser's colour-picker dialog closes; blurring releases
    // Chromium's picker activation state cleanly so clicking again always reopens the dialog.
    const onNativeClose = () => {
      if (document.activeElement === el) el.blur();
    };
    el.addEventListener("change", onNativeClose);
    return () => el.removeEventListener("change", onNativeClose);
  }, []);
  return (
    <label className="mm-fmt-color" title={title}>
      <span aria-hidden="true" style={glyphBold ? { fontWeight: 700 } : undefined}>
        {glyph}
      </span>
      <input
        ref={ref}
        type="color"
        aria-label={ariaLabel}
        disabled={disabled}
        defaultValue={value}
        onChange={(e) => onPick(e.target.value)}
        onBlur={(e) => {
          if (e.currentTarget.value !== value) e.currentTarget.value = value;
        }}
      />
    </label>
  );
}

/** Docked MindManager-style Format ribbon strip sitting cleanly above the canvas (never floating
 *  over topics). Buttons call `preventDefault` on mousedown so clicking B / I / U / S / colour while
 *  inline-editing formats the selected text in place without blurring the editor; when not editing,
 *  the same controls style the selected topic(s). */
export default function FormatBar({
  hasSelection,
  style,
  branchColor,
  lineDash,
  topicSpacing,
  onStyle,
  onBranchColor,
  onLineDash,
  onTopicSpacing,
  formatPainterMode = "off",
  onFormatPainter,
  onApplyStyleToLevel,
  infoOpen,
  onToggleInfo,
}: FormatBarProps) {
  const keepFocus = (e: ReactMouseEvent) => e.preventDefault();
  const s = style;
  const isBold = s?.fontWeight === "bold" || s?.fontWeight === "700";
  const isItalic = s?.fontStyle === "italic";
  const isUnderline = hasDecoration(s?.textDecoration, "underline");
  const isStrike = hasDecoration(s?.textDecoration, "line-through");
  const curSize = s?.fontSize ? String(parseFontSizePx(s.fontSize)) : "";
  const curShape = s?.shape
    ? s.shape
    : s?.borderRadius === "4px"
      ? "box"
      : s?.borderRadius === "14px"
        ? "rounded"
        : s?.borderRadius === "999px"
          ? "pill"
          : "";

  const applyInlineOrNode = (tag: InlineTag, fallback: () => void) => {
    const ed = activeInlineEditor();
    if (ed) {
      toggleInline(ed, tag);
      return;
    }
    if (hasSelection) fallback();
  };

  const applyTextColor = (color: string) => {
    const ed = activeInlineEditor();
    if (ed) {
      applyColor(ed, color);
      return;
    }
    if (hasSelection) onStyle({ color });
  };

  const applyShape = (value: string) => {
    if (!hasSelection) return;
    if (!value) onStyle({ shape: undefined, borderRadius: "" });
    else if (value === "box") onStyle({ shape: undefined, borderRadius: "4px" });
    else if (value === "rounded") onStyle({ shape: undefined, borderRadius: "14px" });
    else if (value === "pill") onStyle({ shape: undefined, borderRadius: "999px" });
    else onStyle({ shape: value as NodeShape });
  };

  return (
    <div
      className="mm-formatbar mm-edit-chrome"
      role="toolbar"
      aria-label={t("toolbar.format")}
      data-disabled={!hasSelection || undefined}
    >
      {/* Object format: shape + fill / border / branch colours */}
      <span className="mm-eyebrow">{t("panel.shape")}</span>
      <select
        className="mm-select mm-fmt-select"
        aria-label={t("panel.shape")}
        title={t("panel.shape")}
        value={curShape}
        disabled={!hasSelection}
        onChange={(e) => applyShape(e.target.value)}
      >
        {SHAPE_OPTIONS.map((opt) => (
          <option key={opt.value || "default"} value={opt.value}>
            {t(opt.labelKey)}
          </option>
        ))}
      </select>

      <ColorSwatchInput
        glyph="■"
        title={t("panel.fillColour")}
        ariaLabel={t("panel.fillColour")}
        disabled={!hasSelection}
        value={hexOr(s?.background, "#ffffff")}
        onPick={(hex) => onStyle({ background: hex })}
      />
      {s?.background || s?.fill ? (
        <button
          type="button"
          className="mm-fmt-btn"
          title={t("panel.noFill")}
          aria-label={t("panel.noFill")}
          disabled={!hasSelection}
          onMouseDown={keepFocus}
          onClick={() => onStyle({ background: "", fill: undefined })}
        >
          ✕
        </button>
      ) : null}

      <ColorSwatchInput
        glyph="▢"
        title={t("panel.borderColour")}
        ariaLabel={t("panel.borderColour")}
        disabled={!hasSelection}
        value={hexOr(borderHex(s?.border), "#3f6fb0")}
        onPick={(hex) => onStyle({ border: `2px ${borderLineStyle(s?.border)} ${hex}` })}
      />
      <select
        className="mm-select mm-fmt-select"
        aria-label={t("canvas.fmt.borderStyle")}
        title={t("canvas.fmt.borderStyle")}
        value={s?.border ? borderLineStyle(s.border) : ""}
        disabled={!hasSelection}
        onChange={(e) => {
          const v = e.target.value as "" | "solid" | "dashed" | "dotted";
          if (!v) onStyle({ border: "" });
          else {
            const col = hexOr(borderHex(s?.border), hexOr(branchColor, "#3f6fb0"));
            onStyle({ border: `2px ${v} ${col}` });
          }
        }}
      >
        <option value="">─</option>
        <option value="solid">{t("panel.solid")}</option>
        <option value="dashed">{t("panel.dashed")}</option>
        <option value="dotted">{t("panel.dotted")}</option>
      </select>
      {s?.border ? (
        <button
          type="button"
          className="mm-fmt-btn"
          title={t("panel.noBorder")}
          aria-label={t("panel.noBorder")}
          disabled={!hasSelection}
          onMouseDown={keepFocus}
          onClick={() => onStyle({ border: "" })}
        >
          ✕
        </button>
      ) : null}

      <ColorSwatchInput
        glyph="⟿"
        title={t("panel.branchConnectorColour")}
        ariaLabel={t("common.branchColour")}
        disabled={!hasSelection}
        value={hexOr(branchColor, "#3f6fb0")}
        onPick={onBranchColor}
      />
      {onLineDash ? (
        <select
          className="mm-select mm-fmt-select"
          aria-label={t("canvas.fmt.branchLine")}
          title={t("canvas.fmt.branchLine")}
          value={lineDash ?? "solid"}
          disabled={!hasSelection}
          onChange={(e) => onLineDash(e.target.value as "solid" | "dashed" | "dotted")}
        >
          <option value="solid">{t("panel.solid")}</option>
          <option value="dashed">{t("panel.dashed")}</option>
          <option value="dotted">{t("panel.dotted")}</option>
        </select>
      ) : null}

      <span className="mm-vdiv" />

      {/* Typography: font family + size + A+ / A- */}
      <select
        className="mm-select mm-fmt-select"
        aria-label={t("panel.topicFontFamily")}
        title={t("panel.topicFontFamily")}
        value={s?.fontFamily ?? ""}
        disabled={!hasSelection}
        onChange={(e) => onStyle({ fontFamily: e.target.value })}
      >
        <option value="">{t("panel.font")}</option>
        <option value="sans-serif">{t("panel.sans")}</option>
        <option value="serif">{t("panel.serif")}</option>
        <option value="monospace">{t("panel.mono")}</option>
        <option value='"Microsoft JhengHei", "Microsoft YaHei", sans-serif'>微軟正黑體</option>
        <option value='"Noto Sans TC", "PingFang TC", sans-serif'>思源黑體</option>
      </select>

      <select
        className="mm-select mm-fmt-size"
        aria-label={t("panel.fontSize")}
        title={t("panel.fontSize")}
        value={curSize}
        disabled={!hasSelection}
        onChange={(e) => onStyle({ fontSize: e.target.value ? `${e.target.value}px` : "" })}
      >
        <option value="">Aa</option>
        {FONT_SIZES.map((px) => (
          <option key={px} value={String(px)}>
            {px}
          </option>
        ))}
      </select>

      <button
        type="button"
        className="mm-fmt-btn"
        title={t("panel.increaseFontSize")}
        aria-label={t("panel.increaseFontSize")}
        disabled={!hasSelection}
        onMouseDown={keepFocus}
        onClick={() => onStyle({ fontSize: stepFontSize(s?.fontSize, 1) })}
      >
        A+
      </button>
      <button
        type="button"
        className="mm-fmt-btn"
        title={t("panel.decreaseFontSize")}
        aria-label={t("panel.decreaseFontSize")}
        disabled={!hasSelection}
        onMouseDown={keepFocus}
        onClick={() => onStyle({ fontSize: stepFontSize(s?.fontSize, -1) })}
      >
        A−
      </button>

      <span className="mm-vdiv" />

      {/* Text emphasis: B / I / U / S (works both on selected topic AND inline-editing selection) */}
      <button
        type="button"
        className="mm-fmt-btn"
        title={t("panel.bold")}
        aria-label={t("panel.bold")}
        aria-pressed={isBold}
        data-active={isBold || undefined}
        disabled={!hasSelection}
        onMouseDown={keepFocus}
        onClick={() => applyInlineOrNode("b", () => onStyle({ fontWeight: isBold ? "" : "bold" }))}
        style={{ fontWeight: 800 }}
      >
        B
      </button>
      <button
        type="button"
        className="mm-fmt-btn"
        title={t("panel.italic")}
        aria-label={t("panel.italic")}
        aria-pressed={isItalic}
        data-active={isItalic || undefined}
        disabled={!hasSelection}
        onMouseDown={keepFocus}
        onClick={() =>
          applyInlineOrNode("i", () => onStyle({ fontStyle: isItalic ? "" : "italic" }))
        }
        style={{ fontStyle: "italic" }}
      >
        I
      </button>
      <button
        type="button"
        className="mm-fmt-btn"
        title={t("panel.underline")}
        aria-label={t("panel.underline")}
        aria-pressed={isUnderline}
        data-active={isUnderline || undefined}
        disabled={!hasSelection}
        onMouseDown={keepFocus}
        onClick={() =>
          applyInlineOrNode("u", () =>
            onStyle({ textDecoration: toggleDecoration(s?.textDecoration, "underline") }),
          )
        }
        style={{ textDecoration: "underline" }}
      >
        U
      </button>
      <button
        type="button"
        className="mm-fmt-btn"
        title={t("panel.rt.strikethrough")}
        aria-label={t("panel.rt.strikethrough")}
        aria-pressed={isStrike}
        data-active={isStrike || undefined}
        disabled={!hasSelection}
        onMouseDown={keepFocus}
        onClick={() =>
          applyInlineOrNode("s", () =>
            onStyle({ textDecoration: toggleDecoration(s?.textDecoration, "line-through") }),
          )
        }
        style={{ textDecoration: "line-through" }}
      >
        S
      </button>

      <span className="mm-vdiv" />

      {/* Quick text colours + arbitrary colour picker */}
      <div className="mm-fmt-swatches">
        {QUICK_TEXT_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className="mm-fmt-dot"
            title={`${t("panel.textColour")} ${c}`}
            aria-label={`${t("panel.textColour")} ${c}`}
            disabled={!hasSelection}
            onMouseDown={keepFocus}
            onClick={() => applyTextColor(c)}
            style={{ background: c }}
          />
        ))}
        <ColorSwatchInput
          glyph="A"
          glyphBold
          title={t("panel.textColour")}
          ariaLabel={t("panel.textColour")}
          disabled={!hasSelection}
          value={hexOr(s?.color, "#23211c")}
          onPick={applyTextColor}
        />
      </div>

      <span className="mm-vdiv" />

      {onFormatPainter ? (
        <button
          type="button"
          className="mm-fmt-btn"
          title={t("canvas.fmt.painterTitle")}
          aria-label={t("canvas.fmt.painter")}
          aria-pressed={formatPainterMode !== "off"}
          data-active={formatPainterMode !== "off" || undefined}
          disabled={!hasSelection && formatPainterMode === "off"}
          onMouseDown={keepFocus}
          onClick={() => onFormatPainter(false)}
          onDoubleClick={() => onFormatPainter(true)}
        >
          {formatPainterMode === "locked"
            ? `🖌 ${t("canvas.fmt.painter")} 🔒`
            : `🖌 ${t("canvas.fmt.painter")}`}
        </button>
      ) : null}

      {onApplyStyleToLevel ? (
        <button
          type="button"
          className="mm-fmt-btn"
          title={t("canvas.menu.applyStyleToLevel")}
          aria-label={t("canvas.menu.applyStyleToLevel")}
          disabled={!hasSelection}
          onMouseDown={keepFocus}
          onClick={onApplyStyleToLevel}
        >
          {t("canvas.fmt.applyLevel")}
        </button>
      ) : null}

      <button
        type="button"
        className="mm-fmt-btn"
        title={t("panel.resetStyle")}
        aria-label={t("panel.resetStyle")}
        disabled={!hasSelection}
        onMouseDown={keepFocus}
        onClick={() => onStyle(RESET_STYLE_PATCH)}
      >
        {t("common.reset")}
      </button>

      {onTopicSpacing ? (
        <select
          className="mm-select mm-fmt-select"
          aria-label={t("canvas.fmt.spacing")}
          title={t("canvas.fmt.spacing")}
          value={topicSpacing ?? "normal"}
          onChange={(e) => onTopicSpacing(e.target.value as TopicSpacing)}
        >
          <option value="compact">{t("canvas.fmt.spacingCompact")}</option>
          <option value="normal">{t("canvas.fmt.spacingNormal")}</option>
          <option value="spacious">{t("canvas.fmt.spacingSpacious")}</option>
        </select>
      ) : null}

      <span className="mm-grow" />

      <button
        type="button"
        className="mm-fmt-btn"
        aria-pressed={infoOpen}
        data-active={infoOpen || undefined}
        title={t("panel.topicInfo")}
        onClick={onToggleInfo}
      >
        {t("panel.topicInfo")}
      </button>
    </div>
  );
}
