import type { NodeStyle } from "./model/types";

/** Standard topic font size presets (px) shared by the Format bar and Topic Info Style tab. */
export const FONT_SIZES = [10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36] as const;

/** Quick inline/topic text colours (red / green / blue / amber / ink). */
export const QUICK_TEXT_COLORS = ["#e23b3b", "#1b8a5e", "#3f6fb0", "#b5852a", "#111827"] as const;

/** Reset patch that clears every per-topic visual override back to the map/level default. */
export const RESET_STYLE_PATCH: Partial<NodeStyle> = {
  background: "",
  border: "",
  borderRadius: "",
  shape: undefined,
  fill: undefined,
  color: "",
  fontWeight: "",
  fontStyle: "",
  fontSize: "",
  fontFamily: "",
  textDecoration: "",
  fillImage: "",
  maxWidth: "",
  shadow: undefined,
};

/** Whether a CSS `textDecoration` string includes the given token (`underline` or `line-through`). */
export function hasDecoration(
  textDecoration: string | undefined,
  token: "underline" | "line-through",
): boolean {
  return (textDecoration ?? "").split(/\s+/).includes(token);
}

/** Toggle `underline` or `line-through` on a CSS `textDecoration` string while preserving the other. */
export function toggleDecoration(
  textDecoration: string | undefined,
  token: "underline" | "line-through",
): string {
  const tokens = (textDecoration ?? "").split(/\s+/).filter(Boolean);
  const idx = tokens.indexOf(token);
  if (idx >= 0) tokens.splice(idx, 1);
  else tokens.push(token);
  return tokens.join(" ");
}

/** Parse a CSS px font size (e.g. "16px"), falling back to `fallback` when unset or invalid. */
export function parseFontSizePx(fontSize: string | undefined, fallback = 14): number {
  const n = Number.parseFloat(fontSize ?? "");
  return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
}

/** Step a font size up (+1) or down (-1) through `FONT_SIZES`, returning a CSS px string. */
export function stepFontSize(fontSize: string | undefined, dir: -1 | 1, fallback = 14): string {
  const cur = parseFontSizePx(fontSize, fallback);
  if (dir > 0) {
    const next = FONT_SIZES.find((s) => s > cur);
    return `${next ?? FONT_SIZES[FONT_SIZES.length - 1]}px`;
  }
  for (let i = FONT_SIZES.length - 1; i >= 0; i -= 1) {
    if (FONT_SIZES[i] < cur) return `${FONT_SIZES[i]}px`;
  }
  return `${FONT_SIZES[0]}px`;
}

/** Return the active inline topic contentEditable element when a topic is being edited, else null. */
export function activeInlineEditor(): HTMLElement | null {
  const el = document.querySelector<HTMLElement>('[data-mm-inline-edit="true"]');
  if (!el) return null;
  const active = document.activeElement;
  return active === el || (active !== null && el.contains(active)) ? el : null;
}
