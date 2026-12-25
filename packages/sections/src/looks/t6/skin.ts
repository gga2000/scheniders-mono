// The quiet base every t3 look shares, with these looks' heavier titles on
// the parts they borrow whole (the closing photo, the product's story). Their
// grounds are strong colours, so a price's unit, and the total inside the
// order button, take the full ink. On a computer the story's edges meet the
// questions' under it.

import { baseSkin } from "../t3/skin";

export const skinOf = (buttonRadius: string, weight: number) => `${baseSkin(buttonRadius)}
[data-store-root]{--look-unit:1}
[data-store-root] button .text-bk-on-primary\\/80{color:var(--bk-on-primary)}
[data-store-root] :is([data-photo-ask],[data-product-story]) h2{font-weight:${weight}}
@media (min-width:1024px){[data-store-root] [data-product-story]>div{max-width:76rem}}
`;

/** The closing photo's small line, where it crosses from shade into full sun:
 *  heavier, in a glow of the shade's own colour. */
export const lineInTheSun = (shade: string) => `[data-store-root] [data-photo-ask] p{font-weight:600;text-shadow:0 0 .7em ${shade},0 0 .2em ${shade}}
`;
