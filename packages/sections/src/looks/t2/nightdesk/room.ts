// The light a shopper picks on the desk goes on through the whole shop: every
// button and price takes it, and the shades of the shop's own main colour (the
// night, the cards) turn with it, on this page and on the next ones, until a page
// is loaded anew. The look's page-wide CSS does the colouring (ROOM in css.ts),
// so a shop in another look that borrows the desk keeps its colours.

import { SHADES, shadeIn, wordsIn } from "./light";

/** Lights the shop in `light`, as the browser writes it («rgb(…)»), with the
 *  words that read on it. */
export function lightTheShop(light: string, words: string): void {
  const shop = document.querySelector<HTMLElement>("[data-store-root]");
  // In the store editor the shop keeps the colours the merchant is choosing.
  if (!shop || shop.closest("[data-preview]")) return;
  // The shop's own colours stand on the element itself, whatever light it is in.
  const own = (name: string) => shop.style.getPropertyValue(`--bk-${name}`).trim();
  const shades = SHADES.map((name) => [name, shadeIn(own(name), own("primary"), light)] as const);
  const [[, page], [, card]] = shades;
  const { style, dataset } = document.documentElement;
  for (const [name, colour] of [...shades, ["light", light], ["words", words], ["text", wordsIn(light, own("ink"), [page, card])]]) style.setProperty(`--desk-${name}`, colour);
  dataset.deskLight = own("scheme");
}

/** Whether the shopper has lit the shop before, on this visit. */
export const isShopLit = (): boolean => "deskLight" in document.documentElement.dataset;
