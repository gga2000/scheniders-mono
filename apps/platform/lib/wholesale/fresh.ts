import { priceFor } from "@scheniders/shared/wholesale";
import { goodKey, goodName } from "./goods";
import type { Fresh, Good, Goods, HomeShop } from "./schemas";

/** New goods that arrived: who to tell, and each shop's own price of them. */

export type FreshShop = Fresh["shops"][number];
export type LastFresh = NonNullable<Fresh["last"]>;

/** The shops that buy this kind; when none ever did, all of them. */
export function buyersOf(shops: readonly FreshShop[]): string[] {
    const buyers = shops.filter((shop) => shop.pieces > 0);
    return (buyers.length ? buyers : shops).map((shop) => shop.id);
}

export interface FreshLine {
    key: string;
    name: string;
    image: string | null;
    price: number;
}

/** The new goods with the price this shop gets, as its own page shows them. What sold out since is left out. */
export function linesFor(goods: Goods, picked: LastFresh["goods"], shop: Pick<HomeShop, "level">, specials: FreshShop["specials"]): FreshLine[] {
    const keys = new Set(picked.map(goodKey));
    const agreed = new Map(specials.map((special) => [goodKey(special), special.price]));
    return goods.items.filter((good: Good) => keys.has(goodKey(good)) && good.free > 0)
        .map((good) => ({ key: goodKey(good), name: goodName(good), image: good.image, price: priceFor(good, goods.settings, shop.level, agreed.get(goodKey(good)), 1) }));
}
