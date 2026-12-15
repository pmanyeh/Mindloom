/** True when `el` is an active text-entry surface (input/textarea/select or an active contentEditable),
 *  ignoring the canvas's invisible IME-standby capture sink on a selected-but-not-editing topic. */
export function isEditableElement(el: EventTarget | null | undefined): boolean {
  if (!el || typeof el !== "object") return false;
  const h = el as HTMLElement;
  if (h.dataset?.mmImeStandby === "true") return false;
  return !!h.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(h.tagName ?? "");
}
