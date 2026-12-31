/** What a wholesale shop's page hears back from the store. No zod here: the phone reads it. */

/**
 * Why nothing was written. closed: the link opens nothing any more; many: five
 * lists wait already; gone, price: goods or prices changed since the page was
 * opened; shut: the merchant is changing his prices; answered: he was faster;
 * changed: the account or the plan moved.
 */
export const SHOP_REFUSALS = ["closed", "many", "gone", "price", "shut", "answered", "changed"] as const;
export type ShopRefusal = (typeof SHOP_REFUSALS)[number];

/** busy: too many in an hour. failed: no internet, too slow, or trouble in the store. */
export type ShopAnswer = "ok" | "busy" | "failed" | ShopRefusal;

const has = <K extends string>(value: unknown, key: K): value is Record<K, unknown> => typeof value === "object" && value !== null && key in value;

export function readAnswer(status: number, body: unknown): ShopAnswer {
  if (status === 429) return "busy";
  if (status !== 200 || !has(body, "ok")) return "failed";
  if (body.ok === true) return "ok";
  return (has(body, "reason") && SHOP_REFUSALS.find((reason) => reason === body.reason)) || "failed";
}
