// The product page of the t2 looks, and the shared pages' buttons and fields.
//
// On a phone it is one column. On a computer the photo stays put on the
// reader's first side, as tall as the window leaves room for, while the name,
// the choice, the button and the facts run beside it. Same technique as the
// cart and checkout grid in the storefront's globals.css: the page's <main>
// draws no box, so the store root is the grid.
//
// What the shopper picks (a size, a colour, how many) is one tile everywhere.
// A look says only what its tile is made of, on the store root:
//   --t2-corner     the clear buttons (WhatsApp, sort, filter)
//   --t2-button     the main button, the quantity beside it, and what the
//                   shared pages draw round: their buttons, steps and tags
//   --t2-pick       a tile; --t2-card: a wide tile (prices by quantity)
//   --t2-tile, --t2-edge        a tile's ground and its line
//   --t2-field      the ground of a field to write in, where it is not the
//                   second colour of the page
//   --t2-picked, --t2-on-picked a picked tile's ground and its words
//   --t2-stage, --t2-thumb      the photo's frame and the small photos
//   --t2-bar, --t2-gap          what the header covers of a computer's window,
//                               and the room between it and the photo
//   --t2-name-gap   the same over the product's name, where the photo has none
//   --t2-name       the size of a product's name, as long as two lines hold it
//   --t2-wide, --t2-side        how wide the header is on a computer, and its
//                               room at each side: the photo and the words end
//                               where the header does
//   --t2-letter-ground, --bk-letter   the first letter of a product that has
//                                     no photo, and the ground it stands on
// The page says one thing back: --t2-over, the height of what a shop has over
// its header. An opening takes it from its own height.

import { OVER_HEADER_CSS } from "../over-header";

const PDP = '[data-store-root]:has([data-section-type="product_facts"])';
export const ARABIC = ":is(:lang(ar),:lang(ckb),:lang(ku))";
/** The box around one section of the page. */
const boxOf = (type: string) => `div:has(>[data-section-type="${type}"])`;
/** Beside the photo on a computer, in the order the merchant keeps them. */
const BUY = ["spec_bar", "pdp_info_block", "pdp_variants", "pdp_add_to_cart", "desk_row", "product_facts", "car_check", "works_on"];
const BUY_BOXES = BUY.map((t) => `${PDP} ${boxOf(t)}`).join(",");
/** What a look draws about the product across the page: how large it is, how it
 *  compares. It may stand between the facts and the questions. */
const SCENES = `:is(${["product_size", "spec_compare"].map((t) => `[data-section-type="${t}"]`).join(",")})`;
const QUESTIONS = '[data-section-type="accordion_richtext"]';
/** A list of questions right under one of them, or under such a scene, goes on
 *  in the column; one a merchant keeps further down stays where it stands. */
const LISTS = BUY.flatMap((t) => ["", `+div:has(>${SCENES})`].map((scene) => `${PDP} ${boxOf(t)}${scene}+div:has(>${QUESTIONS})`));
const LIST_UNDER = LISTS.join(",");
const NONE_AFTER = `:not(:has(~div>:is(${BUY.map((t) => `[data-section-type="${t}"]`).join(",")})))`;
/** What ends the column: the list under its last box, or that box itself. */
const LAST_BOX = [
  `${PDP} :is(${BUY.map(boxOf).join(",")})${NONE_AFTER}:not(:has(+div>${QUESTIONS}),:has(+div>${SCENES}):has(+div+div>${QUESTIONS}))`,
  ...LISTS.map((list) => `${list}${NONE_AFTER}`),
].join(",");

/** The room beside the page on a computer, and the column for what is written beside the photo. */
const BESIDE = "max(var(--t2-side,2.5rem),50% - var(--t2-wide,96rem)/2 + var(--t2-side,2.5rem))";
const BUY_COLUMN = "[buy-start] minmax(0,clamp(22rem,36%,34rem)) [buy-end]";
const PHOTO_COLUMN = "[photo-start] minmax(0,1fr) [photo-end]";

/** A tall photo spreads its spare height evenly over the rows beside it: what
 *  ends the column takes nearly all of them, so the others stay close. */
const LAST_ROWS = 60;

/** On a computer: the photo's own part of the page reaches the window's edge
 *  beside it, and the photo stays where it is. For a look that draws something
 *  under the photo which comes in from there. */
export const PHOTO_FROM_THE_EDGE = `
${PDP} ${boxOf("pdp_gallery")}{grid-column:full-start/photo-end;display:grid;grid-template-columns:subgrid;align-items:start;overflow-x:clip}
${PDP}${ARABIC} ${boxOf("pdp_gallery")}{grid-column:photo-start/full-end}
${PDP} ${boxOf("pdp_gallery")}>*{grid-column:photo}
`;

/** Our own cut-out example photos in a page's CSS, plain or through the image
 *  optimizer (see `isCutOut` in pic.tsx). Night desk's stand in a room of their
 *  own, so its product page treats them like a shop's photos. */
export const CUT_OUT = ':is([src*="looks%2Ft2_"],[src*="looks/t2_"]):not([src*="t2_nightdesk"])';

/** Where a photo smaller than its box stands in it: its margins there, and the
 *  same in the words of `object-position` for a photo drawn before it is
 *  measured. That one reaches `over` past the box at both ends, for the part of a
 *  tall photo that is cut off there. */
const AT = {
  start: { margins: "0 auto", position: (over: string) => `min(50%,${over})` },
  center: { margins: "auto", position: () => "50%" },
  end: { margins: "auto 0", position: (over: string) => `max(50%,100% - ${over})` },
} as const;

interface ShapeOptions {
  /** What the look puts round the photo: corners, a frame, a shadow. */
  drawn?: string;
  /** The room that needs above it and at its sides, and below it. */
  room?: string;
  under?: string;
  /** Where the photo stands in the box; on a line, `start` is the reader's. */
  block?: keyof typeof AT;
  inline?: keyof typeof AT;
  /** How much of a tall photo may be cut off for it to stand wider: less than the
   *  section allows its WholePhoto, or that one melts the sides all the same. */
  crop?: number;
}

/** A box in which a shop's photo keeps its own shape, as large as the box lets
 *  it: for the large boxes of a page, where the sides that carry its ground on
 *  (helpers/whole-photo) would show. One on a plain ground still fills the box:
 *  nobody sees where it ends.
 *  It has this shape before the page's code runs; only one on a plain ground, one
 *  that lies and one that loads when it comes near are measured first. While it
 *  loads, a quiet panel stands in its place. */
export const keepsShape = (box: string, { drawn = "", room = "0px", under = room, block = "start", inline = "center", crop = 0 }: ShapeOptions = {}): string => {
  const frame = (more = "", photo = "") => `${box} [data-photo-frame]${more}:has(>img:not(${CUT_OUT})${photo})`;
  const zoom = 1 / (1 - crop);
  const over = `var(--h)*${((zoom - 1) / 2).toFixed(4)}`;
  const early = frame(":not([data-ground])", ':not([sizes^="auto"])');
  return `
${box}{container-type:size;overflow:visible}
${frame()}{--w:calc(100cqw - 2*${room});--h:calc(100cqh - ${room} - ${under});inset:${room} ${room} ${under}}
${frame()}>img{transform:none!important}
${frame('[data-ground="own"]')}{margin-block:${AT[block].margins};margin-inline:${AT[inline].margins};width:min(var(--w),var(--h)*var(--photo-shape)*${zoom.toFixed(3)});height:min(var(--h),var(--w)/var(--photo-shape))}
${early}{margin-inline:${AT[inline].margins};width:fit-content;min-width:min(var(--w),var(--h)*.5625);background-color:color-mix(in srgb,var(--bk-ink) 6%,transparent)}
${early}>img{position:relative!important;inset:calc(-1*${over}) auto auto!important;width:auto!important;height:calc(var(--h)*${zoom.toFixed(3)})!important;max-width:var(--w);margin-inline:auto;object-position:50% ${AT[block].position(over)}}
${frame("[data-ground]")},${early}{${drawn}}`;
};

interface EvenGround {
  /** Its colours from top to bottom, evenly spaced: down the left edge and down the right edge. */
  left: string;
  right: string;
  /** How much of the right edge's colour there is, evenly spaced from the left edge (0) to the right one (1). */
  across: readonly number[];
  /** Where the last colour stands. */
  end?: string;
}

/** The even part of one of our opening photos (a sky, a wall) is drawn: a
 *  compressed photo shows blotches in it. It has the photo's own colours, and
 *  the photo, see-through where the ground is bare, lies over it. */
export const evenGround = (photo: string, { left, right, across, end = "100%" }: EvenGround): string => {
  const mix = `linear-gradient(90deg,${across.map((part) => `rgb(0 0 0/${part})`).join(",")})`;
  return `
${photo}{background:linear-gradient(${left} ${end})}
${photo}::before{content:"";position:absolute;inset:0;background:linear-gradient(${right} ${end});-webkit-mask-image:${mix};mask-image:${mix}}`;
};

/** An opening that goes on behind the header. Only right under it: further down
 *  the page it would lie over the end of the section above. */
export const behindHeader = (opening: string): string => `
[data-section-type="site_header"]+main>:first-child ${opening}{margin-top:-4rem}
@media (min-width:1024px){[data-section-type="site_header"]+main>:first-child ${opening}{margin-top:-5rem}}`;

/** A photo that keeps its shape. The line of the focus goes round it, not round the room beside it. */
const SHAPED = '[data-ground="own"]:not([data-bright])';

/** One photo of the product page's stage, to use with `keepsShape`. */
export const STAGE_PHOTO = "[data-gallery-stage]>div>div";
/** On a phone the stage is square and as wide as the page: a tall photo gives up this much for a wider place. */
export const STAGE_CROP = 0.13;

/** The promises' own colour runs down to the footer when they end the page. */
export const FOOT_UNDER_PROMISES = 'main:has(>:last-child>[data-section-type="shop_promises"])+[data-section-type="site_footer"]>footer{margin-top:-1px}';

/** An order form that stands on the page itself, in no box of its own: its
 *  fields are as wide as the note above it. In a shop whose cards have an edge
 *  or a shadow it is a card like the others, and keeps their room. */
export const OPEN_ORDER_FORM = '[data-section-type="checkout_form"] div:has(>form){padding-inline:calc(var(--bk-card-drawn,0)*20px)}';

/** The shop's own line over the header: one or two messages stand still in the
 *  middle of a phone, and on a computer all of them do. More of them run on a
 *  phone, to the side their words are read towards, so a message shows its
 *  first word first. A line with a clock is read from its words to the clock. */
const LINE = '[data-section-type="announcement_bar"]';
const LINE_RUNS = `${LINE} .animate-marquee`;
/** The dot between two messages is painted on a space: where the line breaks,
 *  the browser drops the space, and no dot is left hanging. */
const standsStill = (line: string): string => `
${line}{display:block;width:100%;padding-inline:14px;white-space:normal;text-align:center;text-wrap:balance;animation:none}
${line}>span,${line}>span>span{display:inline}
${line}>span .font-label{display:inline-block;padding-inline:0}
${line}>span>span:not(:last-child)::after{content:" ";font-size:14px;word-spacing:26px;background:radial-gradient(circle at 50% 50%,currentColor 2.2px,transparent 3px);opacity:.5}
${line}>span+span,${line}>span>span>[aria-hidden]{display:none}`;
const LINE_CSS = `
${LINE} [role="region"]{display:flex;align-items:center;min-height:37px;border:0!important}
${LINE} .font-label{padding-inline:14px;font-size:14px;font-weight:600;letter-spacing:0;text-transform:none}
${LINE} .font-label+[aria-hidden]{width:5px;height:5px;border-radius:99px;background-color:currentColor;font-size:0}
${LINE_RUNS}{flex-shrink:0}
[data-store-root]${ARABIC} ${LINE} [role="region"]{direction:rtl}
:where([data-store-root]${ARABIC}) ${LINE_RUNS}{animation-name:t2-line}
[data-store-root]${ARABIC} [data-section-type="countdown_announcement"] [role="region"]>div{flex-direction:row-reverse}
@keyframes t2-line{to{transform:translateX(50%)}}
@media (max-width:1023px){${standsStill(`${LINE_RUNS}:not(:has(>span>span:nth-child(3)))`)}}
@media (min-width:1024px){${standsStill(LINE_RUNS)}}
@media (prefers-reduced-motion:reduce){${standsStill(LINE_RUNS)}}`;

const TILES = ':is([data-section-type="pdp_variants"] [data-axis-value],[data-buy-cluster] [data-layer="offer-cards"] label)';
const PICKED = ':is([data-section-type="pdp_variants"] [data-axis-value][aria-pressed="true"],[data-buy-cluster] [data-layer="offer-cards"] label:has(input:checked))';

/** The button of a product, or of a colour or size of it, that is sold out: it
 *  says so and looks it, and what belongs to buying (how many, paying at the
 *  door, the bar at the bottom of the screen) stays away. */
const SOLD_OUT = ":is([data-buy-button],[data-buy-bar]) button:disabled";

/** A colour shown as its own photo: the photo stays on the light tile, and the
 *  name under it takes the picked tile's ground. The tiles are all of one size,
 *  three in a row, or four where that leaves no lone one behind; a colour without
 *  a photo of its own fills its box. */
const COLOUR_PHOTO = '[data-section-type="pdp_variants"] [data-axis-value]:has([data-axis-photo])';
const COLOUR_ROW = '[data-section-type="pdp_variants"] [role="group"]>div:has([data-axis-photo])';
const COLOUR_TILES = `
${COLOUR_ROW}{display:grid;grid-template-columns:repeat(3,minmax(0,124px))}
@media (min-width:360px){${COLOUR_ROW}:has(>:first-child:is(:nth-last-child(4),:nth-last-child(7),:nth-last-child(8),:nth-last-child(n+10))){grid-template-columns:repeat(4,minmax(0,124px))}}
${COLOUR_PHOTO}{min-width:0;padding:10px 4px;gap:8px;border-radius:min(var(--t2-pick),22px)!important}
${COLOUR_PHOTO}[aria-pressed="true"]{background-color:var(--t2-tile)!important;box-shadow:inset 0 0 0 3px var(--t2-picked)!important;color:var(--bk-ink)!important}
[data-axis-photo]{height:84px;border-radius:calc(min(var(--t2-pick),22px)*.6)}
[data-axis-photo]>[aria-hidden]{width:100%;height:100%;border-radius:0}
[data-axis-name]{border-radius:99px;padding:1px 10px;font-size:15px}
[aria-pressed="true"]>[data-axis-name]{background-color:var(--t2-picked);color:var(--t2-on-picked)}`;
/** The small photos of the shared pages fill their box; one of our own cut-outs has the product's shape and is shown whole. */
export const SMALL_PHOTOS = ':is([data-axis-photo],[data-bar-product],[data-gallery-thumbs],[data-live-results],[data-section-type^="cart_"],[data-section-type^="checkout_"])';

/** A cut line («…») is cut at the box of its text, and the tail of «ج», the dots
 *  of «ي» and the three over «ش» stand a little outside it. The box holds them
 *  and gives the room back as margin; a class of the element's own wins. After
 *  the last of several lines comes the hidden next one: small text gets less
 *  room under it, or the hamza of that line looks out. */
const WHOLE_LETTERS = `
html body :where([data-store-root]) :where(.truncate,[class*="line-clamp-"]){padding-block:.06em .16em;margin-block:-.06em -.16em}
html body :where([data-store-root]) :where([class*="line-clamp-"]:not(.font-bk-display)){padding-bottom:.08em;margin-bottom:-.08em}`;

/** The name, the price and what the price says. A name stands in its look's own
 *  size as long as about two lines hold it (`--name-ems`: how wide it is, from
 *  pdp_info_block), a longer one in a smaller size. The old price stands beside
 *  the price. Under them one tag says that it is a sale and what it saves, and
 *  how few are left follows it. */
const INFO = "[data-pdp-info-plain]";
const NAME_AND_PRICE = `
${INFO}{container-type:inline-size;flex-flow:row wrap;align-items:baseline;gap:8px 10px}
${INFO}>*{order:9;flex:0 0 100%}
${INFO}>h1{order:1;font-size:min(var(--t2-name),max(var(--t2-name-least,1.625rem),calc(174cqw/(var(--name-ems,1)*var(--bk-display-wide,1.15)))))}
${INFO}>[data-pdp-short]{order:2}
${INFO}>div{display:contents}
${INFO}>div>:is(bdi,s){order:3;margin-top:.6rem}
${INFO}:has(>div>span,>[data-pdp-stock])::before{content:"";order:4;flex:0 0 100%;margin-bottom:-8px}
${INFO}>span,${INFO}>div>span{--end:min(var(--t2-pick),1rem);order:5;flex:none;align-self:center;padding:4px 12px;border-radius:0;font-size:15px;line-height:24px;font-weight:700;white-space:nowrap}
${INFO}>span{border-start-start-radius:var(--end);border-end-start-radius:var(--end);background-color:var(--bk-primary)!important;color:var(--bk-on-primary)!important}
${INFO}>div>span{order:6;border-radius:var(--end);background-color:color-mix(in srgb,var(--bk-primary) 16%,transparent);color:var(--bk-ink)!important}
${INFO}>span~div>span{margin-inline-start:-10px;border-start-start-radius:0;border-end-start-radius:0}
${INFO}>[data-pdp-stock]{order:7;flex:none;align-self:center;font-size:15px;color:var(--bk-primary-text)!important}`;

/** Quiet words in one solid colour: see-through Arabic shows a spot at every
 *  joint, where two letters overlap. */
const SOLID_INK = "[data-store-root]{--bk-ink-soft:var(--bk-ink-soft-solid)!important;--bk-ink-faint:var(--bk-ink-faint-solid)!important}";

/** A look sets its big titles close and its names tight, as its own title face
 *  lets it (`--t2-own` is how wide that one stands, `--bk-display-wide` the
 *  shop's). Another face the shop picked gets the room its letters need:
 *  --t2-lead between the lines of a title, --t2-lines for a cut name, whose last
 *  line keeps its tails. With the look's own face both are 0. */
const TITLE_FACE = `[data-store-root]{--t2-other:min(1,max(var(--bk-display-wide,1.15) - var(--t2-own),var(--t2-own) - var(--bk-display-wide,1.15))*9999);--t2-lead:calc(var(--t2-other)*var(--bk-display-leading,0));--t2-lines:calc(var(--t2-other)*1.55)}`;

/** A field to write in: an order's, the tracking page's, the search. */
const FIELD = ':is(:is([data-section-type="checkout_form"],[data-section-type="order_tracker"]) :is(input:not([type=radio],[type=checkbox]),select,textarea),[data-catalog-search])';

/** The shared − n + of the product page and the cart. In an Arabic store + stands
 *  on the left, where a look's own cards have it (add.client.tsx). */
const STEPPERS = '[data-buy-quantity]>div,[data-section-type="cart_line_items"] [role="group"]';

/** For a look whose own titles are bold, not black: what other sections set in the
 *  heaviest letters a face has (cart, order form, the bar under a product) is as
 *  heavy as the rest of the page, and no page loads one more file for it. */
export const BOLD_AT_MOST = "[data-store-root] .font-black{font-weight:700}";

/** Half of the sorting box's arrow, a line that runs a little above the corner of
 *  its tile so that the two meet in a point. A browser draws its own arrow on
 *  the very edge of the box. */
const half = (to: string) => `linear-gradient(${to},transparent calc(50% - .3px),currentColor 50% calc(50% + 1.8px),transparent calc(50% + 2.1px))`;

export const PRODUCT_PAGE_CSS = `${OVER_HEADER_CSS}${LINE_CSS}${WHOLE_LETTERS}${SOLID_INK}${TITLE_FACE}
[data-store-root]{--bk-radius-pill:var(--t2-button)!important;--t2-over:calc(var(--line-over,0px) + var(--strip-over,0px))}
[data-name-letter]{background:var(--t2-letter-ground)}
[data-section-type="pdp_info_block"]>section{padding-bottom:0}${NAME_AND_PRICE}
[data-section-type="pdp_variants"]>section{padding-block:1.5rem 0}
[data-section-type="pdp_add_to_cart"]>section{padding-block:1.75rem 1rem}
${TILES}{background-color:var(--t2-tile)!important;border:2px solid var(--t2-edge)!important;color:var(--bk-ink)!important;box-shadow:none!important}
${PICKED}{background-color:var(--t2-picked)!important;border-color:var(--t2-picked-edge,var(--t2-picked))!important;color:var(--t2-on-picked)!important}
[data-section-type="pdp_variants"] [role="group"]>p{margin-bottom:10px;font-size:16px}
[data-section-type="pdp_variants"] [data-axis-value]{height:auto;min-height:52px;min-width:68px;padding-inline:18px;border-radius:var(--t2-pick)!important;font-size:16px;font-weight:700}
[data-section-type="pdp_variants"] [data-axis-value]>span[aria-hidden]{width:24px;height:24px;margin-inline-start:-4px;box-shadow:0 0 0 2px #fff,0 0 0 3px rgb(0 0 0/.28)!important}
[data-variant-axes] [data-ask]::after{content:attr(data-ask);border-radius:99px;padding:2px 10px;background-color:var(--bk-primary);color:var(--bk-on-primary);font-size:13px;font-weight:700}${COLOUR_TILES}
[data-axes-stock]:empty{display:none}
${SMALL_PHOTOS} img${CUT_OUT}{object-fit:contain!important}
[data-buy-cluster]{flex-flow:row wrap;gap:12px 10px}
[data-buy-cluster]>*{flex:1 0 100%}
[data-buy-cluster] [data-layer="offer-cards"]{margin-bottom:6px}
[data-buy-cluster] [data-layer="offer-cards"] legend{font-size:20px}
[data-buy-cluster] [data-layer="offer-cards"] label{border-radius:var(--t2-card)!important;padding-inline:16px}
[data-buy-cluster] [data-layer="offer-cards"] label>span[aria-hidden]{border:2px solid color-mix(in srgb,currentColor 38%,transparent)}
[data-buy-cluster] [data-layer="offer-cards"] label:has(input:checked)>span[aria-hidden]{border-color:transparent;background-color:var(--t2-on-picked);color:var(--t2-picked)}
[data-buy-quantity]{flex:0 0 auto}
[data-buy-quantity]>span{display:none}
[data-buy-quantity]>div{height:100%;min-height:60px;border:2px solid var(--t2-edge)!important;border-radius:var(--t2-button)!important;background-color:var(--t2-tile)!important;box-shadow:none!important}
[data-buy-quantity] button{width:46px;height:100%}
[data-buy-button]{flex:1 1 11rem}
[data-buy-button] button{height:100%;min-height:60px;padding-block:12px;font-size:18px;border-radius:var(--t2-button)!important}
[data-buy-bar]{border-top:0!important;background-color:var(--bk-surface)!important;box-shadow:0 -1px 0 color-mix(in srgb,var(--bk-ink) 9%,transparent),0 -10px 28px -14px rgb(0 0 0/.24)!important;-webkit-backdrop-filter:none;backdrop-filter:none;padding-inline:16px;padding-bottom:max(10px,env(safe-area-inset-bottom))}
[data-buy-bar] button{min-height:52px;font-size:16px;border-radius:var(--t2-button)!important}
${SOLD_OUT}{background-color:color-mix(in srgb,var(--bk-ink) 9%,transparent)!important;color:var(--bk-ink-soft-solid)!important;border-color:transparent!important;outline:0!important;box-shadow:none!important;transform:none!important;cursor:not-allowed}
${SOLD_OUT}>.material-symbols-outlined{display:none}
[data-buy-cluster]:has([data-buy-button] button:disabled)>:is([data-buy-quantity],[data-buy-note]),[data-buy-bar]:has(button:disabled){display:none}
[data-bar-product]>:first-child>span:first-child:has(img){border-radius:var(--t2-thumb);background-color:var(--bk-surface-alt)}
[data-store-root]${ARABIC} :is([data-buy-cluster],[data-buy-button] button,[data-buy-bar] button,[data-buy-cluster]>a,${STEPPERS}){flex-direction:row-reverse}
:is([data-section-type="cart_line_items"],[data-section-type="checkout_order_summary"]) .line-clamp-2,[data-section-type="trust_strip"]{text-wrap:balance}
:is([data-buy-cluster],[data-section-type="cart_summary"]) a[href^="https://wa.me"]{min-height:56px}
:is([data-buy-cluster],[data-section-type="cart_summary"],[data-section-type="sticky_cta_bar"]) a[href^="https://wa.me"]{background-color:transparent!important;color:var(--bk-ink)!important;border:2px solid var(--bk-ink)!important;border-radius:var(--t2-corner)!important;box-shadow:none!important}
[data-buy-cluster] a[href^="https://wa.me"] svg{filter:none}
[data-section-type="sticky_cta_bar"] a{text-align:center;text-wrap:balance}
@media (max-width:339px){[data-order-bar]>:last-child>:first-child{display:none}}
[data-gallery-stage]{max-width:none;border-radius:var(--t2-stage)}
[data-gallery-stage] canvas:has(~img${CUT_OUT}){display:none}
[data-gallery-stage] img${CUT_OUT}{-webkit-mask-image:none!important;mask-image:none!important;transform:none!important;object-fit:contain}
[data-gallery-stage]:has(img:not(${CUT_OUT})){background-color:transparent}
@media (max-width:1023.98px){${keepsShape(STAGE_PHOTO, { drawn: "border-radius:var(--t2-stage)", block: "center", crop: STAGE_CROP })}}
[data-gallery-stage] button:focus-visible:has(${SHAPED}){box-shadow:none}
[data-gallery-stage] button:focus-visible ${SHAPED}::before{content:"";position:absolute;inset:0;z-index:1;border-radius:inherit;box-shadow:inset 0 0 0 3px var(--bk-focus-ring)}
[data-gallery-thumbs]{max-width:none;margin-top:10px;gap:8px}
[data-gallery-thumbs]>button{border-radius:var(--t2-thumb);background-color:var(--bk-surface-alt)}
:is([data-catalog-filter-open],[data-catalog-sort]){min-height:48px;padding-inline:16px;font-weight:700;color:var(--bk-ink)!important;background-color:transparent!important;border:2px solid var(--bk-ink)!important;border-radius:var(--t2-corner)!important}
[data-catalog-sort] option{color:var(--bk-ink);background-color:var(--bk-surface)}
[data-catalog-sort]{appearance:none;padding-inline-end:44px;background:${half("to top right")} right 23px center/8px 8px no-repeat,${half("to top left")} right 15px center/8px 8px no-repeat}
[class*="direction:rtl"] [data-catalog-sort]{background-position:left 15px center,left 23px center}
[data-catalog-rail] button{min-height:48px;padding-inline:20px;font-size:16px;font-weight:700;border-width:2px;border-radius:var(--t2-corner)!important}
[data-catalog-rail]:has(>button:only-child){display:none}
[data-section-id="__catalog_all_products__"]>section{padding-top:1.5rem}
[data-section-id="__catalog_all_products__"] [data-catalog-width]>div:first-child{margin-top:0}
@media (min-width:1024px){
${PDP}{display:grid;grid-auto-flow:row dense;align-content:start;grid-template-columns:[full-start] ${BESIDE} ${PHOTO_COLUMN} 2.5rem ${BUY_COLUMN} ${BESIDE} [full-end]}
${PDP}${ARABIC}{grid-template-columns:[full-start] ${BESIDE} ${BUY_COLUMN} 2.5rem ${PHOTO_COLUMN} ${BESIDE} [full-end]}
${PDP}>*,${PDP}>:where(main)>*{grid-column:full;min-width:0}
${PDP} ${boxOf("pdp_gallery")}{grid-column:photo;grid-row:span ${BUY.length + LAST_ROWS}}
${PDP} [data-section-type="pdp_gallery"]{position:sticky!important;top:var(--t2-bar);padding-top:0;--small:0rem}
${PDP} [data-section-type="pdp_gallery"]:has([data-gallery-thumbs]){--small:6rem}
${PDP} [data-section-type="pdp_gallery"] section{padding-inline:0;padding-top:var(--t2-gap)}
${PDP} [data-section-type="pdp_info_block"]>section{padding-top:var(--t2-name-gap,var(--t2-gap));--t2-name-least:2rem}
${PDP} [data-section-type="pdp_gallery"] section>div{max-width:none}
${PDP} [data-gallery-stage]{aspect-ratio:auto;height:clamp(22rem,calc(100dvh - var(--t2-over) - var(--t2-bar) - var(--t2-gap) - var(--small) - 1.25rem),52rem)}
${keepsShape(STAGE_PHOTO, { drawn: "border-radius:var(--t2-stage)", inline: "start" })}
${BUY_BOXES},${LIST_UNDER}{grid-column:buy}
${LAST_BOX}{grid-row:span ${LAST_ROWS}}
:is(${BUY_BOXES},${LIST_UNDER})>*>section{padding-inline:0}
:is(${LIST_UNDER})>*>section{max-width:none}
}
${FIELD}{background-color:var(--t2-field,var(--bk-surface-alt))!important;box-shadow:0 0 0 1.5px color-mix(in srgb,var(--bk-ink) 22%,transparent)}
${FIELD}:focus{box-shadow:0 0 0 2.5px var(--bk-ink)}
[data-catalog-search]{border:var(--bk-field-border)!important}
span:has(+[data-catalog-search])>.material-symbols-outlined{display:block}
html :is(input,textarea)::placeholder{color:var(--bk-ink-faint-solid);opacity:1}
`;
