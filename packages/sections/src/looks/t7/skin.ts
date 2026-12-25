// What the clothes looks share on the parts they do not draw themselves. In
// a clothes shop the size is the first thing looked for on a product's page,
// so its rings are drawn in clear ink. The lines between a product's good
// points keep to the look's own ink, on a dark ground too.

import { skinOf } from "../t6/skin";

const ink = (share: number) => `color-mix(in srgb,var(--bk-ink) ${share}%,transparent)`;

export const wearSkin = (weight: number) => `${skinOf("999px", weight)}[data-store-root] [data-variant-axes]{--bk-divider:${ink(45)}}
[data-store-root] [data-axis-value]{font-size:1rem}
[data-store-root] [data-product-story] li{border-color:${ink(20)}}
`;
