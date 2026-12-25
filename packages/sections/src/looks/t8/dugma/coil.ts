/** The machine's steel spring in front of a product, and the light over it.
 *  It turns while the product is pushed: the strip is four whole turns, so
 *  it moves on by itself without a seam. */
export const COIL_CSS = `
.dug-coil{position:absolute;inset-inline:0;bottom:-.3rem;height:2.1rem;pointer-events:none;background:url(/example-products/looks/t8_dugma/coil.webp) 0 0/3.99rem 2.1rem repeat-x;filter:drop-shadow(0 .2rem .25rem rgb(0 30 20/.55))}
.dug-light{position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:linear-gradient(rgb(235 255 246/.55),rgb(235 255 246/0) 13%);box-shadow:inset 0 .16rem 0 rgb(255 255 255/.9)}
:is(.group:hover,.group:active)>div .dug-coil{animation:dug-turn .55s linear 2}
@keyframes dug-turn{to{background-position-x:3.99rem}}
@media (min-width:1024px){.dug-coil{height:3rem;bottom:-.45rem;background-size:5.7rem 3rem}@keyframes dug-turn{to{background-position-x:5.7rem}}}
@media (prefers-reduced-motion:reduce){.dug-coil{animation:none!important}}
`;
