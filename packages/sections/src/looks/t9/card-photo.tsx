// The photo on a product's card. While a product has none, the first letter
// of its name stands there, as heavy as the look's own titles.

import type { ComponentProps } from "react";
import { NameLetter } from "../../helpers/name-letter";
import { cardName } from "../../helpers/product-name";
import { ProductPhoto } from "../t3/shared";

export function CardPhoto(props: ComponentProps<typeof ProductPhoto>) {
  return props.product.image_url ? <ProductPhoto {...props} /> : <NameLetter name={cardName(props.product)} />;
}
