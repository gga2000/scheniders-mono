import { normalizeArabic } from "@scheniders/shared";
import type { ShopperWish } from "@/hooks/use-shopper-messages";

/** At least one request, the first given one first. */
export type WishGroup = readonly [ShopperWish, ...ShopperWish[]];

/** Requests for the same thing, however each shopper spelled it, as one. A
 *  group stands where its first request stood in the list. */
export function groupWishes(wishes: readonly ShopperWish[]): WishGroup[] {
    const groups = new Map<string, [ShopperWish, ...ShopperWish[]]>();
    for (const wish of wishes) {
        const key = normalizeArabic(wish.wanted);
        const group = groups.get(key);
        if (group) group.push(wish);
        else groups.set(key, [wish]);
    }
    return [...groups.values()];
}
