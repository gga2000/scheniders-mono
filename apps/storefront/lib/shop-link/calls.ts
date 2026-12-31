import { z } from "zod";
import { SHOP_REFUSALS } from "./answers";
import { shopCodeSchema } from "./page-data";

/** What a shop's page says to the store (app/api/shop-link), and what the database answers. The phone reads answers.ts. */

const uuid = z.guid();
const link = { tenant_id: uuid, code: shopCodeSchema };

export const shopCallSchema = z.discriminatedUnion("say", [
  /** The page was opened. */
  z.object({ say: z.literal("seen"), ...link }),
  /** The number it is looking at is right, or it is not. */
  z.object({ say: z.literal("agree"), ...link, balance: z.number().int() }),
  z.object({ say: z.literal("differ"), ...link, balance: z.number().int() }),
  /** It sends its list, with the prices it saw. `id` is the list's own, so pressed twice it is written once. */
  z.object({
    say: z.literal("ask"),
    ...link,
    id: uuid,
    items: z.array(z.object({ product_id: uuid, variant_id: uuid.nullable(), qty: z.number().int().min(12).max(12_000).multipleOf(12), price: z.number().int().positive() })).min(1).max(200),
    note: z.string().max(200),
  }),
  /** It takes a waiting list back. */
  z.object({ say: z.literal("drop"), ...link, id: uuid }),
  /** It says yes to the plan it is looking at. */
  z.object({ say: z.literal("plan"), ...link, id: uuid }),
]);

type WithoutLink<C> = C extends unknown ? Omit<C, "tenant_id" | "code"> : never;
export type ShopCall = WithoutLink<z.infer<typeof shopCallSchema>>;

/** The database's answer. */
export const shopAnswerSchema = z.union([z.object({ ok: z.literal(true) }), z.object({ ok: z.literal(false), reason: z.enum(SHOP_REFUSALS) })]);
