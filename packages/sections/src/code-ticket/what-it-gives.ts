import type { LocaleCode } from "@scheniders/shared";
import { cs } from "../cart_checkout.strings";
import { formatPercent, formatPriceParts } from "../helpers/format";
import type { StoreCode } from "./use-store-code";

/** What the end of the ticket says before it is torn off: "−10٪", "−5,000", «مجاني». */
export function whatItGives({ coupon, key }: Pick<StoreCode, "coupon" | "key">, locale: LocaleCode): string {
  const amount = (iqd: number) => formatPriceParts(iqd, locale).amount;
  if (coupon) return `−${coupon.kind === "percent" ? formatPercent(coupon.value, locale) : amount(coupon.value)}`;
  const reward = key?.rule?.reward;
  switch (reward?.kind) {
    case "percent":
      return `−${formatPercent(reward.value, locale)}`;
    case "amount":
    case "order_amount":
      return `−${amount(reward.value)}`;
    // The price the goods, or the delivery, come down to.
    case "fixed_price":
    case "delivery_fee":
      return amount(reward.value);
    case "free_delivery":
      return cs("deliveryFree", locale);
    case undefined:
      return "";
  }
}

/** The basket the code needs, as a price; null when it asks for none. */
export function worksFrom({ coupon, key }: Pick<StoreCode, "coupon" | "key">): number | null {
  return coupon?.min_subtotal_iqd ?? key?.rule?.condition.minSubtotalIqd ?? null;
}
