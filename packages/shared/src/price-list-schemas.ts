import { z } from "zod";
import { PRICE_LIST_KINDS, PRICE_LIST_LOOKS, type PriceListItem } from "./price-list";

export const priceListItemSchema = z.object({
  product_id: z.string(),
  price_iqd: z.number().nullable(),
  min_pieces: z.number().nullable(),
}) satisfies z.ZodType<PriceListItem>;

/** public.price_list_by_link */
export const priceListSchema = z.object({
  kind: z.enum(PRICE_LIST_KINDS),
  look: z.enum(PRICE_LIST_LOOKS),
  items: z.array(priceListItemSchema),
});
