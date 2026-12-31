import { z } from "zod";

/**
 * What a wholesale shop sees on its own page (<store>/w/<code>), as
 * public.wholesale_link_open answers it. Never a cost, never how many pieces
 * the merchant has.
 */

const count = z.number().int();
/** A Baghdad day: "2026-12-30". */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const line = z.object({ name: z.string(), image: z.string().nullable(), qty: count, price: count });

const good = z.object({
  product_id: z.guid(),
  variant_id: z.guid().nullable(),
  name: z.string(),
  image: z.string().nullable(),
  /** This shop's price of a piece, and the one from `bulk_dozens` of it. */
  price: count,
  bulk_price: count,
  /** Whole dozens there are; 99 stands for more than it will ever ask for. */
  dozens: count,
  in_stock: z.boolean(),
  /** The shop bought it before. */
  had: z.boolean(),
  /** The merchant told it these goods just came. */
  fresh: z.boolean(),
});

const move = z.object({
  id: z.guid(),
  kind: z.enum(["open", "list", "pay", "back", "trial", "sold", "tback"]),
  day,
  amount: count,
  /** What it did to the account; 0 for goods on trial. */
  adds: count,
  balance: count,
  list_no: count.nullable(),
  method: z.enum(["cash", "zain", "transfer"]).nullable(),
  /** Only what came back or was counted sold. */
  lines: z.array(line),
});

const list = z.object({
  id: z.guid(),
  kind: z.enum(["list", "trial"]),
  list_no: count.nullable(),
  day,
  amount: count,
  off: count,
  stage: z.enum(["pack", "road", "done"]).nullable(),
  cartons: count.nullable(),
  note: z.string().nullable(),
  lines: z.array(line),
  /** What it asked for and did not get. */
  cut: z.array(z.object({ name: z.string(), missing: count })),
});

const ask = z.object({
  id: z.guid(),
  day,
  /** False once the merchant turned it down or crossed it out. */
  waiting: z.boolean(),
  note: z.string().nullable(),
  lines: z.array(z.object({ product_id: z.guid(), variant_id: z.guid().nullable(), name: z.string(), image: z.string().nullable(), qty: count, price: count })),
});

/** Its debt in weekly steps. It stands from the day the shop says yes. */
const plan = z.object({
  id: z.guid(),
  total: count,
  step: count,
  first_on: day,
  agreed_on: day.nullable(),
  still: count,
  /** Steps whose day passed and that are not all paid. */
  late: count,
  next_on: day.nullable(),
  next_amount: count.nullable(),
});

export const shopPageSchema = z.object({
  today: day,
  shop: z.object({ name: z.string(), contact: z.string().nullable() }),
  /** Over zero the shop owes, under zero the merchant holds its money. */
  balance: count,
  /** The last time the two agreed on the number, and what moved since. */
  settled: z.object({ on: day, balance: count, since: count }).nullable(),
  /** The shop said the number is wrong, and nobody settled it yet. */
  differs: z.boolean(),
  /** The newest first. */
  moves: z.array(move),
  lists: z.array(list),
  asks: z.array(ask),
  plan: plan.nullable(),
  /** The merchant is changing his prices: no goods until he is done. `until` is null once the time he said has passed. */
  shut: z.object({ until: z.string().nullable() }).nullable(),
  trial: z.array(z.object({ name: z.string(), image: z.string().nullable(), price: count, pieces: count })),
  bulk_dozens: count,
  goods: z.array(good),
});

export type ShopPageData = z.infer<typeof shopPageSchema>;
export type ShopGood = z.infer<typeof good>;
export type ShopMove = z.infer<typeof move>;
export type ShopList = z.infer<typeof list>;
export type ShopAsk = z.infer<typeof ask>;
export type ShopPlan = z.infer<typeof plan>;

/** The key in the link. */
export const shopCodeSchema = z.string().regex(/^[0-9a-f]{24}$/);
