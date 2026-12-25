// The quiet base every t3 look shares, with these looks' heavier titles on
// the parts they borrow whole (the closing photo, the product's story).

import { baseSkin } from "../t3/skin";

export const skinOf = (buttonRadius: string, weight: number) => `${baseSkin(buttonRadius)}
[data-store-root] :is([data-photo-ask],[data-product-story]) h2{font-weight:${weight}}
`;
