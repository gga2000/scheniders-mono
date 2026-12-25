import { NameLetter } from "../../../helpers/name-letter";
import { Photo } from "./photo";

/** A product's photo, or the first letter of its name while the shop has not
 *  photographed it. */
export function ProductPhoto({ of: product, ...photo }: { of: { name: string; image: string | null }; sizes: string; alt?: string; priority?: boolean }) {
  if (product.image) return <Photo alt="" {...photo} src={product.image} />;
  return <NameLetter name={product.name} />;
}
