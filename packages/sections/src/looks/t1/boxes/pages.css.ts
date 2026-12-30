// The quiet pages in the room of boxes: every question on the label of a box
// in a pile, a policy on the label of one tall box, and the shop's photo
// framed, standing on the box that tells its story.

import { LIST, PAGES_CSS, PHOTO, QUIET, ROW, SHEET, TOLD } from "../pages.css";
import { box, FRAME, PAPER, ROOM_NARROW, ROOM_WIDE } from "./cardboard";

/** An empty layer behind its element's own words. */
const BEHIND = `content:"";position:absolute;z-index:-1`;
/** A box under `part`, with its label. `--in` is the card around the label. */
const boxed = (part: string) => `
${part}{position:relative;isolation:isolate;padding:calc(var(--lid) + var(--in)) calc(var(--in) + var(--proud)) var(--in)}
${part}::before{${BEHIND};inset:0;${box()}}
${part}::after{${BEHIND};inset:calc(var(--lid) + var(--in)) calc(var(--in) + var(--proud)) var(--in);${PAPER}}
`;
/** Where a box stands on the floor. */
const GROUND = "box-shadow:0 1.5rem 1.25rem -1.25rem rgb(0 0 0/.4)";
const STORY = `${TOLD}>div`;
/** The page's first part, which comes up behind the header. */
const FIRST = ":is([data-store-root]>main>div:first-of-type *)";

export const BOXES_PAGES = `${PAGES_CSS}
${QUIET}{--q-title:var(--bk-ink);--q-weight:800;--q-line:1.25;--q-go:var(--bk-primary);--q-on-go:var(--bk-on-primary);--lid:1.125rem;--in:.4375rem;--proud:.3125rem;--side:.625rem;${FRAME};${ROOM_NARROW}}
${QUIET}${FIRST}{margin-top:-3.5rem;padding-top:4.25rem}
${LIST}{margin-inline:var(--side)}
${boxed(ROW)}
${ROW}{--face:var(--bk-accent);--in-row:.875rem}
${ROW}:nth-child(even){--face:var(--bk-primary)}
${ROW}:last-child{${GROUND}}
${boxed(SHEET)}
${SHEET}{--face:var(--bk-primary);--lid:1.75rem;margin-inline:var(--side);${GROUND}!important}
${SHEET}>*{padding:1.25rem 1rem 1.75rem}
${PHOTO}{overflow:visible;margin-inline:1.5rem;background:none;border:.5rem solid var(--bk-surface-alt);box-shadow:0 1px 2px rgb(0 0 0/.3),0 0 1.375rem -.375rem rgb(0 0 0/.55)}
@media (max-width:1023px){
${STORY}{--face:var(--bk-primary);--lid:1.75rem;position:relative;isolation:isolate}
${STORY}::before,${STORY}::after{content:"";grid-area:4/1/6/2;z-index:-1}
${STORY}::before{margin-inline:var(--side);${GROUND};${box()}}
${STORY}::after{margin:calc(var(--lid) + var(--in)) calc(var(--side) + var(--in) + var(--proud)) var(--in);${PAPER}}
${STORY}>div:first-child>[data-i18n-field=paragraphs_i18n]{margin:calc(var(--lid) + var(--in) + 1.25rem) 2.25rem 0}
${STORY}>div:first-child>a{margin:1.5rem 2.25rem calc(var(--in) + 1.375rem)}
}
@media (min-width:1024px){
${QUIET}{--h:var(--q-tall);--lid:1.5rem;--in:.625rem;--proud:.375rem;${ROOM_WIDE}}
${QUIET}${FIRST}{margin-top:-4.5rem;padding-top:6rem;min-height:calc(var(--q-tall) + 4.5rem)}
${TOLD}${FIRST}{padding-top:4.5rem}
${STORY}{min-height:var(--q-tall)}
${LIST}{margin-inline:0}
${ROW}{--in-row:1.5rem}
${SHEET}{--lid:2.25rem;margin-inline:0}
${PHOTO}{margin-top:1.5rem}
${SHEET}>*{max-width:none;padding:2rem clamp(1.5rem,3.4vw,4rem) 3rem}
}
`;
