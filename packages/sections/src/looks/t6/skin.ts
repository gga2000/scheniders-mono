// The quiet base every t3 look shares, with these looks' heavier titles on
// the parts they borrow whole (the closing photo, the product's story). On a
// computer the story's edges meet the questions' under it.

import { baseSkin } from "../t3/skin";

export const skinOf = (buttonRadius: string, weight: number) => `${baseSkin(buttonRadius)}
[data-store-root] :is([data-photo-ask],[data-product-story]) h2{font-weight:${weight}}
@media (min-width:1024px){[data-store-root] [data-product-story]>div{max-width:76rem}}
`;
