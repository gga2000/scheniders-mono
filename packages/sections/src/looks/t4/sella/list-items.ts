import type { Product } from "../../../types";
import { isBoxProduct } from "../../../helpers/box";
import { liveProducts, toTile } from "../shell/product-tile";
import type { ListItem } from "./match-list";

/** Enough for a neighbourhood shop, small enough for the page. */
const MAX_ITEMS = 400;

/** The shop's products with the words each is found by. */
export function listItems(products: Product[]): ListItem[] {
  return liveProducts(products)
    .filter((p) => !isBoxProduct(p))
    .slice(0, MAX_ITEMS)
    .map((p) => ({ ...toTile(p), words: [p.name, p.display_name ?? "", p.brand ?? ""].join(" ") }));
}
