// The shelf a t5 look stands its cards on. In `fives` a phone shows two a
// row, with one across the whole width at the head of every five; a computer
// sets that one as large as the four beside it and changes its side each
// time, and one that is left alone gets its name beside it. In `pairs` two
// always belong together and what is left over stands in the middle. However
// many products a shop has, no row is left with a hole in it. Server-safe.

import type { ComponentProps } from "react";
import type { SectionRenderContext } from "../../_types";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";
import { categoryName } from "../t4/shell/category-name";
import { Title, titleProps } from "../t4/shell/title";
import { titleSize } from "../t4/shell/title-size";
import type { LookGrid } from "../types";
import { wayOf } from "./hero";
import { Scene } from "./scene";

/** The cards of `fives` that a phone sets across its whole width, and the ones
 *  a computer sets two columns wide. */
export const WIDE_ON_PHONE = ":is(:nth-child(5n+1),:last-child:is(:nth-child(5n+2),:nth-child(5n+4)))";
export const WIDE_ON_COMPUTER = ":is(:nth-child(5n+1):not(:nth-last-child(4),:last-child),:nth-child(5n+1):nth-last-child(2)+*)";

/** A category's name stands on one line, and on two when one would cost it
 *  more than a third of its size. */
const CATEGORY = "clamp(4rem,23vw,12rem)";

// `--shot` is a photo's shape and `--shot-wide` that of one across a phone.
// On a computer a photo that spans two columns takes its height from the
// cards beside it, so it has no shape of its own.
const SHELF_CSS = `
.bk-b5{max-width:78rem;margin-inline:auto;padding-bottom:clamp(1rem,5vw,3rem)}
.bk-t5{padding:clamp(1.25rem,5vw,3rem) 0 clamp(1.4rem,3.4vw,2.6rem)}
.bk-t5 h2{font-family:var(--bk-font-display);font-weight:var(--t4-head,800);font-size:${titleSize("clamp(2.6rem,12vw,5.4rem)", "min(92vw,76rem)", 3)};line-height:var(--line5,1.16);text-wrap:balance}
.bk-t5 p{margin-top:.4rem;max-width:34rem;font-size:1.0625rem;line-height:1.7;opacity:.85}
.bk-g5{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--row5,1.75rem) var(--col5,.75rem)}
.bk-more5{min-height:3.25rem;padding-inline:1.75rem;border-radius:var(--round5,99px);border:2px solid currentColor;font-weight:700}
.bk-cat5{position:relative;isolation:isolate;display:flex;flex-direction:column;justify-content:flex-end;min-height:clamp(11rem,46vw,21rem);margin-bottom:clamp(1.5rem,5vw,3rem);padding:1.5rem 0 1.4rem;color:var(--bk-on-secondary)}
.bk-cat5::before{content:"";position:absolute;z-index:-2;inset:0 calc(50% - 50vw);background:var(--bk-secondary)}
.bk-cat5-art{position:absolute;z-index:-1;inset:0 calc(50% - 50vw)}
.bk-cat5 h1{font-family:var(--bk-font-display);font-weight:var(--t4-head,800);font-size:max(min(${CATEGORY},min(92vw,76rem)/(var(--len)*var(--t4-face,1)*1.06)),${titleSize(`${CATEGORY}*.6`, "min(92vw,76rem)", 2)});line-height:max(1.24,var(--line5,1.16));padding-bottom:.18em;text-wrap:balance;overflow-wrap:anywhere}
.bk-cat5 p{max-width:34rem;font-size:1.0625rem;line-height:1.7}
[data-section-type=product_grid]:has(.bk-cat5){overflow-x:clip}
[data-section-type=product_grid]:has(.bk-cat5)>section{padding-top:0}
.bk-g5-pairs{display:flex;flex-wrap:wrap;justify-content:center}
.bk-g5-pairs>*{flex:none;width:calc(50% - var(--col5)/2)}
.bk-g5-pairs>:only-child{width:min(100%,19rem);margin-inline:0}
@media (max-width:699px){
.bk-g5-fives>${WIDE_ON_PHONE}{grid-column:1/-1;--shot:var(--shot-wide,1)}
}
@media (min-width:700px){
.bk-g5{gap:var(--row5-wide,2.4rem) var(--col5-wide,1.25rem)}
.bk-g5-pairs>*{width:calc(25% - var(--col5-wide)*.75 - var(--apart5,1.5rem))}
.bk-g5-pairs>:nth-child(odd){margin-inline-start:var(--apart5,1.5rem)}
.bk-g5-pairs>:nth-child(even){margin-inline-end:var(--apart5,1.5rem)}
.bk-g5-pairs>:nth-child(odd):last-child{margin-inline-end:var(--apart5,1.5rem)}
.bk-g5-pairs>:only-child{width:24rem;margin-inline:0}
.bk-g5-fives{grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-flow:dense}
.bk-g5-fives>:nth-child(5n+1){grid-column:span 2;grid-row:span 2;--fill:1;--shot:auto}
.bk-g5-fives>:nth-child(10n+6){grid-column:3/span 2}
.bk-g5-fives>:nth-child(5n+1):nth-last-child(-n+4){grid-column:span 2;grid-row:auto}
.bk-g5-fives>:nth-child(5n+1):nth-last-child(4){grid-column:auto;--fill:0;--shot:var(--shot-one)}
.bk-g5-fives>:nth-child(5n+1):nth-last-child(2),.bk-g5-fives>:nth-child(5n+1):nth-last-child(2)+*{grid-column:span 2;--fill:0;--shot:6/5}
.bk-g5-fives>:nth-child(5n+1):last-child{display:grid;grid-column:1/-1;grid-template-columns:repeat(2,minmax(0,1fr));align-items:center;gap:clamp(2rem,4.5vw,4rem);--fill:0;--shot:6/5}
.bk-g5-fives>:nth-child(5n+1):last-child .bk-c5-words{flex-direction:column;gap:1.5rem}
.bk-g5-fives>:nth-child(5n+1):last-child h3{font-family:var(--bk-font-display);font-weight:var(--t4-head,800);font-size:clamp(2rem,4vw,3.5rem);line-height:var(--line5,1.2)}
.bk-g5-fives>:nth-child(5n+1):last-child .bk-c5-price{margin-top:.6rem;font-size:1.625rem}
@supports (grid-template-rows:subgrid){
.bk-g5-fives>:nth-child(5n+1):nth-last-child(3),.bk-g5-fives>:nth-child(5n+1):nth-last-child(3)~*{display:grid;grid-row:span 2;grid-template-rows:subgrid;row-gap:0}
}
}
`;

export function ShelfStyle() {
  return (
    <style href="bk-t5-shelf" precedence="bk-sections">
      {SHELF_CSS}
    </style>
  );
}

function Heading({ heading, subheading, locale }: ComponentProps<NonNullable<LookGrid["Heading"]>>) {
  return (
    <div className={cn("bk-t5", wayOf(readsRtl(locale)))}>
      <Title text={heading} field="heading_i18n" />
      {subheading && <p data-i18n-field="subheading_i18n">{subheading}</p>}
    </div>
  );
}

/** A category's name, as large as the page allows, on the wall its look is
 *  photographed against. */
function CategoryHead({ ctx, wall }: { ctx: SectionRenderContext; wall?: Wall }) {
  if (!ctx.category) return null;
  const { locale } = ctx.runtime;
  const rtl = readsRtl(locale);
  const name = categoryName(ctx.category, locale);
  return (
    <div className={cn("bk-cat5", wayOf(rtl))} {...titleProps(name)}>
      <ShelfStyle />
      {wall && (
        <div className={cn("bk-cat5-art", !rtl && "-scale-x-100")} aria-hidden="true">
          <Scene {...wall} eager />
        </div>
      )}
      <h1>{name}</h1>
      {ctx.category.description && <p>{ctx.category.description}</p>}
    </div>
  );
}

/** The photo behind a category's name: a tall one, and a wide one for
 *  computers. What it shows lies on its left, away from an Arabic name; a
 *  name that starts on the left turns the photo around. */
interface Wall {
  tall: string;
  wide?: string;
}

/** A look's grid. `fives` sets one large card with four; `pairs` keeps two
 *  and two together. */
export function shelfOf(look: string, rhythm: "fives" | "pairs", Card: LookGrid["Card"], wall?: Wall): LookGrid {
  return {
    Card,
    gridClassName: `bk-g5 bk-g5-${rhythm} bk-g5-${look}`,
    boxClassName: "bk-b5",
    Heading,
    CategoryHead: ({ ctx }) => <CategoryHead ctx={ctx} wall={wall} />,
    moreClassName: "bk-more5",
  };
}
