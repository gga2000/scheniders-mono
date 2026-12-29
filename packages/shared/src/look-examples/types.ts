import type { ExampleProduct } from "../example-products";
import type { PieceSize } from "../piece-size";
import type { I18nString } from "../types/store-config-v2";

/**
 * An example product drawn for one store template: a coherent set the look
 * is photographed with, plus the colours and sizes its cards show. Photos
 * live in apps/storefront/public/example-products/looks/<template id>/.
 */
export interface LookExample extends Omit<ExampleProduct, "features" | "gallery_urls"> {
  /** The slug of the look's starter category it stands in. */
  category?: string;
  /** A feature's own photo is optional here: a look may draw its features as text. */
  features: (Omit<ExampleProduct["features"][number], "image_url"> & { image_url?: string })[];
  /** More photos of the same product, the main one left out. */
  gallery_urls?: string[];
  /** `image_url`: the product in that colour, where the look has a photo of it. */
  colours?: { label_i18n: I18nString; hex: string; image_url?: string }[];
  /** Sizes as the shop writes them ("M", "40"). */
  sizes?: string[];
  /** The ages it suits, whole years. */
  ages?: [min: number, max: number];
  /** A perfume's notes in the order they come out: first, heart, base. */
  notes?: I18nString[][];
  /** Outer size, for looks that draw products to scale. */
  size_cm?: PieceSize;
  /** The cars it fits, as a shop writes them on a product (car-fit.ts). */
  fits_i18n?: I18nString;
  /** The materials it works on, as a shop writes them on a product (works-on.ts). */
  works_on_i18n?: I18nString;
  /** Other details as a shop fills them in, in the order they are read (a jeweller's karat and weight). */
  details?: { key: string; name_i18n: I18nString; value_i18n: I18nString }[];
}

export const lookExampleImage = (templateId: string, name: string) =>
  `/example-products/looks/${templateId}/${name}.webp`;
