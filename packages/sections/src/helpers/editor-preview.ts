/** The store editor shows the shop's real pages in a frame on the shop's own
 *  address (/_preview/<store>/…). What happens there is the merchant trying
 *  things out, so none of it may reach the shop's records. */
export function inEditorPreview(): boolean {
  return window.location.pathname.startsWith("/_preview/");
}
