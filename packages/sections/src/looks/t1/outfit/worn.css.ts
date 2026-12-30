// What somebody is buying, worn (worn.client): the figure as large as the room
// it is given, two outfits side by side, and photos a shop took itself edge to
// edge, like a page of a lookbook.

export const FIGURE = "[data-worn=figure]";
export const PRINTS = "[data-worn=prints]";
/** One outfit from the shoulders to the floor: it leaves room beside it. */
export const TALL = "[data-worn][data-tall][data-count=\"1\"]";

/** The pieces are measured in `--W`, the width of the figure, as in the look's
 *  opening. The shoes stand on the floor. */
export const WORN_CSS = `
[data-worn]{position:relative;container-type:size;min-width:0;min-height:0}
${FIGURE}{overflow-x:clip}
${FIGURE}>div{--W:min(100cqh / var(--high),100cqw / (var(--n) * .78 + .02));position:absolute;inset:auto 0 0;display:flex;justify-content:center}
${FIGURE}>div>span{position:relative;isolation:isolate;flex:none;width:calc(var(--W) * .78);height:calc(var(--W) * var(--high))}
${FIGURE} img{position:absolute;top:calc(var(--W) * var(--at));left:50%;width:calc(var(--W) * var(--k));height:calc(var(--W) * var(--k));max-width:none;translate:-50% 0}
${FIGURE} [data-place="0"]{z-index:3}
${FIGURE} [data-place="1"]{z-index:2}
${FIGURE} [data-place="2"]{z-index:1}
${FIGURE}>div>span:has([data-place="2"])::after{content:"";position:absolute;inset:auto 0 -1.6%;width:92%;height:7%;margin-inline:auto;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--t1o-ink) 44%,transparent),transparent)}
${PRINTS}{display:grid;grid-template-columns:minmax(0,1fr)}
${PRINTS}>img{width:100%;height:100%;min-height:0;object-fit:cover;object-position:50% 25%}
${PRINTS}:is([data-count="2"],[data-count="4"]){grid-template-columns:repeat(2,minmax(0,1fr))}
${PRINTS}[data-count="4"]{grid-template-rows:repeat(2,minmax(0,1fr))}
${PRINTS}[data-count="3"]{grid-template:repeat(2,minmax(0,1fr))/minmax(0,3fr) minmax(0,2fr)}
${PRINTS}[data-count="5"]{grid-template:repeat(2,minmax(0,1fr))/minmax(0,3fr) minmax(0,2fr) minmax(0,2fr)}
${PRINTS}:is([data-count="3"],[data-count="5"])>:first-child{grid-row:1/-1}
@media (prefers-reduced-motion:no-preference){
[data-worn] img{animation:t1o-wear .7s cubic-bezier(.2,.85,.25,1) backwards;view-transition-name:match-element;view-transition-class:o-tile}
${FIGURE} [data-place="0"]{--from:0,-7%;animation-delay:.18s}
${FIGURE} [data-place="2"]{--from:0,14%;animation-delay:.32s}
}
@keyframes t1o-wear{from{opacity:0;transform:translate(var(--from,9%,0))}30%{opacity:1}}
`;
