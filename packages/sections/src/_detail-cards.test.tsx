// A look's product card that prints one of the product's own details needs the
// page to load them. `LOOKS_WITH_DETAILS_ON_CARDS` says which looks do, apart
// from the drawings, so a new card can be forgotten there: its line would then
// show on pages that load the details for another reason and nowhere else.

import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PACKS } from "./looks";
import { LOOKS_WITH_DETAILS_ON_CARDS } from "./looks/detail-cards";
import type { Product } from "./types";

const grids = PACKS.flatMap((pack) => Object.entries(pack.grids ?? {}));

it.each(grids)("%s: the page loads the details its card reads", (id, { Card }) => {
  let reads = false;
  const product: Product = {
    id: "p1",
    name: "Product",
    price: 20_000,
    image_url: "https://x.example/p.jpg",
    stock_quantity: 5,
    get attributes() {
      reads = true;
      return [];
    },
  };
  renderToStaticMarkup(<Card product={product} locale="ar" index={0} priority={false} />);
  expect(reads).toBe(LOOKS_WITH_DETAILS_ON_CARDS.has(id));
});
