// Vertical placement of the drag-to-relate grip on a topic node's outward edge (right for a
// right-growing branch, left for a left-growing one — both grip and collapse toggle mirror together
// via `tipLeft`, so they always share the SAME edge). The collapse/expand toggle sits directly on the
// outgoing branch junction (vertically centred at 50%, 18px tall → [50% − 9, 50% + 9]). When a
// same-edge toggle is present, the 16px grip drops slightly lower (50% + 18px → top at 50% + 10px) so
// it clears the toggle at EVERY node height without overlapping. Pure + constant-shared so a clearance
// test can mirror the CSS exactly.

export const GRIP_SIZE = 16; // px square (matches the inline width/height)
export const GRIP_BELOW_CENTER = 16; // px the grip drops below centre when no toggle shares the edge
export const TOGGLE_SIZE = 18; // px diameter of .mm-collapse-toggle on desktop (centred at 50%)
export const GRIP_BELOW_TOGGLE_CENTER = 18; // px below 50% when a centred toggle shares the edge (18 − 8 = 10 > 9)

/** The CSS `top` for the grip element (a separate `translateY(-50%)` centres it on this point). */
export function relateGripTopCss(sameEdgeToggle: boolean): string {
  const offset = sameEdgeToggle ? GRIP_BELOW_TOGGLE_CENTER : GRIP_BELOW_CENTER;
  return `calc(50% + ${offset}px)`;
}

/** Resolve the grip's [top, bottom] px for a concrete node height — mirrors `relateGripTopCss` for tests. */
export function relateGripRectPx(
  h: number,
  sameEdgeToggle: boolean,
): { top: number; bottom: number } {
  const offset = sameEdgeToggle ? GRIP_BELOW_TOGGLE_CENTER : GRIP_BELOW_CENTER;
  const topPoint = 0.5 * h + offset;
  const top = topPoint - GRIP_SIZE / 2; // translateY(-50%)
  return { top, bottom: top + GRIP_SIZE };
}

/** The collapse toggle's bottom edge in px (centred at 50%, height 18 → bottom at 0.5·h + 9). */
export function collapseToggleBottomPx(h: number): number {
  return 0.5 * h + TOGGLE_SIZE / 2;
}
