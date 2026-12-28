// The quiet base of these five looks: the one the t6 looks share, with a
// taller closing photo on a phone. Each of these is a whole poster, its
// words on the calm wall over the subject. The count beside a list's name
// is small and lies on a strong colour here, so it is muted less, and a
// field's hint takes the page's own ink, not a grey. On a computer every
// part starts and ends where the menu does. The lines between a product's
// good points are drawn in the look's ink, and a row of filters with only
// «الكل» in it asks nothing, so it is not drawn. `--above` is what stands
// over an opening: the shop's strip of news and, in a preview shop, the
// merchant app's own bar.
//
// The home page's bar lies on the opening. Where the shop hides it, or puts
// another part first, the bar takes a line of its own, as on every other
// page: on that part the shop's name would lie on the part's own title.

import { skinOf as baseSkin } from "../t6/skin";
import { NAME_CSS } from "./name";
import { SHELF_CSS } from "./shelf";

export const skinOf = (opening: string, buttonRadius: string, weight: number) => `${baseSkin(buttonRadius, weight)}${SHELF_CSS}${NAME_CSS}[data-store-root]:has(main>div:first-of-type>[data-section-type]:not([data-section-type=${opening}])) [data-look-header]{position:relative;background:var(--bk-surface);color:var(--bk-ink)}
@media (max-width:1023px){[data-store-root] [data-photo-ask]{aspect-ratio:9/16;max-height:52rem}}
[data-store-root] [data-photo-ask] h2{font-size:clamp(2.5rem,11vw,3.6rem);line-height:1.2}
[data-store-root] [data-photo-ask] p{font-size:1.125rem;font-weight:600}
@media (min-width:1024px){[data-store-root] [data-photo-ask]{height:min(88svh,52rem)}
[data-store-root] [data-photo-ask] h2{font-size:clamp(4rem,5.4vw,5.6rem)}
[data-store-root] [data-photo-ask] p{font-size:1.5rem}}
[data-store-root] button>.opacity-60{opacity:.85}
[data-store-root] [data-product-story] li{border-color:color-mix(in srgb,var(--bk-ink) 24%,transparent)}
[data-store-root] [data-catalog-rail]:has(>button:only-child){display:none}
body:has([data-look-strip]) [data-store-root]{--above:5.5rem}
[data-store-root] :is(input,textarea)::placeholder{color:var(--bk-ink);opacity:.55}
@media (min-width:1024px){[data-store-root] :is(section[class*="72rem"],[data-photo-ask]>div,[data-product-story]>div,footer>div){max-width:none;padding-inline:max(3rem,calc(50% - 43rem))}}
`;
