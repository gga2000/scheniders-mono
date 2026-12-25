/** Takes the shopper to a field that needs them. The browser's own focus
 *  scroll stops at the nearest edge, which on a small phone is under the
 *  bar fixed to the bottom of the screen. */
export function showField(field: HTMLElement | null | undefined): void {
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ block: "center" });
}
