// A few of the shop's products for a page that is whole without them: "you may
// also like" under a thank-you, the pieces beside an empty cart.

import { optionalPart } from "./catalog-lookup";
import { listProducts } from "./queries";
import type { Product } from "./types";

/** One number for every such page, so they share one cached list. */
const FEW = 12;

/** A failed read shows the page without them (`optionalPart`). */
export const fewProducts = (tenantId: string): Promise<Product[]> =>
  optionalPart(listProducts(tenantId, { limit: FEW }), []);
