// The parts a store places by itself, so that a shopper finds a product and
// can ask about it: rows of products (what the ads show, what this phone
// opened lately, other products under a product), the questions on a product's
// page, and the search that found nothing. They stand between a look's own
// parts, so they speak its way: the shape of its photos, the weight of its
// figures, its buttons, and no outline around anything.

/** The box of each row. It is in the page with or without products. */
export const SHELVES =
  ":is([data-section-type=ad_products],[data-section-type=seen_lately],[data-section-type=pdp_related_products]:has([data-shelf-row]))";

const ROOT = "[data-store-root]";
const ROW = `${ROOT} ${SHELVES}`;
const ADS = `${ROOT} [data-section-type=ad_products]`;
const NOTHING_FOUND = `${ROOT} [data-search-wish]`;
const PRODUCTS = `${ROOT} :is(${SHELVES},[data-search-wish])`;
const ASK = `${ROOT} [data-section-type=product_questions]`;
const FORMS = `${ROOT} :is([data-section-type=product_questions],[data-search-wish])`;

export interface FindingLook {
  /** Shape and corner of a product's photo, as on the look's own cards. */
  photo: string;
  corner: string;
  /** How wide a product is, on a phone and on a computer. */
  tile?: [string, string];
  /** Weight of the look's titles and figures. */
  weight: number;
  /** Corner of a box with words in it. */
  box?: string;
  /** Names stand under the middle of the photo. */
  centred?: boolean;
  /** The look's shelves run from edge to edge, so these parts bring the
   *  margin the look's own words have. */
  toEdge?: boolean;
}

export const findingCss = ({ photo, corner, tile = ["8.25rem", "11rem"], weight, box = "1.25rem", centred, toEdge }: FindingLook) => `
${ROW} section{padding-block:2.25rem${toEdge ? ";padding-inline:1.25rem" : ""}}
${ROW} h2,${ASK} h2{font-size:clamp(1.9rem,8.2vw,2.3rem);font-weight:${weight};line-height:1.35}
${ROW} h2+p{font-size:1rem}
${ROW} ul{gap:.85rem${toEdge ? ";margin-inline:-1.25rem;padding-inline:1.25rem" : ""}}
${ROW} li{width:${tile[0]}}
${ADS} li{width:calc(${tile[0]}*1.25)}
${PRODUCTS} li>a{overflow:visible;border:0!important;border-radius:0!important;background:none!important}
${PRODUCTS} li>a>div{aspect-ratio:${photo};border-radius:${corner}}
${PRODUCTS} li>a>span{justify-content:flex-start;gap:.1rem;padding:.7rem .15rem 0${centred ? ";text-align:center" : ""}}
${PRODUCTS} li .line-clamp-2{font-size:.95rem;line-height:1.35}
${centred ? `${PRODUCTS} li .tabular-nums{justify-content:center}\n` : ""}${PRODUCTS} .tabular-nums>bdi{font-family:var(--bk-font-display);font-weight:${weight}}
${ROW} .tabular-nums>bdi{font-size:1.15rem}
${NOTHING_FOUND} .tabular-nums>bdi{font-size:.95rem}
${ROW} section>a{border:0!important;border-radius:${box}!important;background:var(--bk-surface-alt)!important}
${NOTHING_FOUND} .font-bk-display{font-size:1.6rem;font-weight:${weight};line-height:1.35}
${toEdge ? `${ROOT} [data-section-type=product_grid] :is([data-search-wish],[data-catalog-empty]){padding:0 1.25rem 3rem}\n` : ""}${NOTHING_FOUND}>.p-4,${ASK} :is(li,[role=status]>div,details>div){border:0!important;border-radius:${box}!important;background:var(--bk-surface-alt)!important}
${FORMS} :is(textarea,input){border:1px solid color-mix(in srgb,var(--bk-ink) 45%,transparent)!important;border-radius:min(${box},1rem)!important}
${FORMS} :is(button[type=submit],summary,a[href*="wa.me"]){border-radius:var(--look-r)!important}
@media (min-width:1024px){
${ROW} section{padding-block:3.5rem${toEdge ? ";padding-inline:4rem" : ""}}
${ROW} h2,${ASK} h2{font-size:3rem}
${ROW} ul{gap:1.5rem${toEdge ? ";margin-inline:0;padding-inline:0" : ""}}
${ROW} li{width:${tile[1]}}
${ADS} li{width:calc(${tile[1]}*1.25)}
${PRODUCTS} li .line-clamp-2{font-size:1.05rem}
${ROW} .tabular-nums>bdi{font-size:1.4rem}
}
`;
