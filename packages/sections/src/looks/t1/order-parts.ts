// Where the parts of the order pages stand in what the shop's own sections
// print (cart_line_items, cart_summary, checkout_form, checkout_order_summary,
// order_confirmation, order_tracker), for the files that lay them out: what the
// five looks share (orders.css), the tiles (tiles.css) and each look's own.

export const ROOT = "[data-store-root]";
/** A section says its own language (`dressAs`). */
export const READS_RTL = ":is(:lang(ar),:lang(ckb),:lang(ku))";

/** One dressed section. Two attributes, so it wins over the utilities the
 *  shared markup carries. */
export const on = (...parts: string[]) => `${ROOT} :is(${parts.map((p) => `[data-dressed=${p}]`).join()})`;
/** The page that holds it, and its wrapper there. */
export const holds = (part: string) => `:has(>.schn-section>[data-dressed=${part}])`;
export const page = (part: string) => `${ROOT}:has(>main>div>.schn-section>[data-dressed=${part}])`;
export const place = (of: string, part: string) => `${page(of)}>main>div${holds(part)}`;

/** A line of the cart and of the checkout's summary: its photo (when the
 *  shop shows them), its words, and what stands at its end. */
export const LINE = `${on("cart", "order")} li>div:first-child`;
export const PHOTO = `${LINE}>div:nth-last-child(3)`;
export const WORDS = `${LINE}>div:nth-last-child(2)`;
export const END = `${LINE}>:last-child`;
export const NAME = `${WORDS}>p:first-child`;
export const PRICE = `${on("cart")} li>div:first-child>div:nth-last-child(2)>p:last-child`;

/** The one large button of a page. */
export const GO = `${on("cart", "sum", "empty", "form", "thanks", "track")} .bg-bk-primary`;

/** The square beside it: the shop's WhatsApp, or its phone. */
export const SIDE = `${on("sum", "form", "thanks", "track")} :is([data-soft-whatsapp],[data-side])`;

/** Read out, and not drawn. */
export const HIDE = "position:absolute;width:1px;height:1px;margin:0;padding:0;overflow:hidden;clip-path:inset(50%)";

/** A page's title on one line: `size` large where its letters fit into `room`. */
export const oneLine = (h1: string, size: string, room: string) => `
${h1}{width:auto;line-height:1.2;white-space:nowrap}
${h1} :is(.fit,.fit>span,.fit>span>span){display:inline;width:auto;inline-size:auto;font-size:inherit;container-type:normal}
${h1} .fit::after{content:none}
${h1}>span{font-size:min(${size},(${room}) / (var(--stack) * var(--longest) * .52 * var(--bk-display-wide,1.15)))}
`;

/** The rows a page's own two sections share, whichever place the merchant
 *  gives them among the others. */
export const sameRow = (a: string, b: string) =>
  [1, 2, 3, 4].map((n) => `${ROOT}>main:has(>div:nth-child(${n})>.schn-section>[data-dressed=${a}])>div:is(${holds(a)},${holds(b)}){grid-row:${n}}`).join("");
