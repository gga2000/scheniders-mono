// The shade she picks, swiped over the edge between the photo and the buying
// sheet: on the light sheet a colour shows as it is.

import { productAxes } from "../../../helpers/variant-axes";
import type { Product } from "../../../types";
import { RougeSeamClient } from "./rouge_seam.lazy";

export function RougeSeam({ product }: { product: Product }) {
  const colour = productAxes(product).colour;
  const colours = (colour?.values ?? []).filter((c) => c.available).map(({ label, hex }) => ({ label, hex }));
  if (!colour || colours.length === 0) return null;
  return <RougeSeamClient productId={product.id} option={colour.name} colours={colours} />;
}
