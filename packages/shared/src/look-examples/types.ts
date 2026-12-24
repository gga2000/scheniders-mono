import type { ExampleProduct } from "../example-products";
import type { PieceSize } from "../piece-size";
import type { I18nString } from "../types/store-config-v2";

/**
 * An example product drawn for one store template: a coherent set the look
 * is photographed with, plus the colours and sizes its cards show. Photos
 * live in apps/storefront/public/example-products/looks/<template id>/.
 */
export interface LookExample extends Omit<ExampleProduct, "features" | "gallery_urls"> {
  /** The product page's highlight cards; a photo on one is optional. */
  features: (Omit<ExampleProduct["features"][number], "image_url"> & { image_url?: string })[];
  /** More photos of the same product, the main one left out. */
  gallery_urls?: string[];
  colours?: { label_i18n: I18nString; hex: string }[];
  /** Sizes as the shop writes them ("M", "40"). */
  sizes?: string[];
  /** The piece's outer size seen from the front, for looks that draw it. */
  dimensions?: PieceSize;
}

export const lookExampleImage = (templateId: string, name: string) =>
  `/example-products/looks/${templateId}/${name}.webp`;
