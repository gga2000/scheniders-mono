import { normalizeArabic } from "@scheniders/shared/arabic-search";
import { daysAgo } from "./days";
import { dueToday } from "./plan-view";
import type { Home, HomeShop } from "./schemas";

/** Who to ask today, who stopped coming, and the shops as filtered and sorted on the page. */

export interface Ask {
    shop: HomeShop;
    amount: number;
    /** Promised for today or before, a step of its plan falls today, or late. */
    why: "promise" | "step" | "late";
    /** Already reminded today: stays in sight, last. */
    asked: boolean;
}

/** A promise or a step that is due comes first, then the most late money; reminded today goes last. */
export function asksOfToday(home: Home): Ask[] {
    return home.shops
        .flatMap((shop): Ask[] => {
            if (shop.balance <= 0) return [];
            const asked = shop.reminded_on === home.today;
            if (shop.promise_on && shop.promise_on <= home.today) return [{ shop, amount: Math.min(shop.promise_amount ?? shop.balance, shop.balance), why: "promise", asked }];
            // A promise for a later day: it is not asked before that day.
            if (shop.promise_on) return [];
            const step = dueToday(shop.plan, home.today);
            if (step > 0) return [{ shop, amount: shop.late + step, why: shop.late > 0 ? "late" : "step", asked }];
            return shop.late > 0 ? [{ shop, amount: shop.late, why: "late", asked }] : [];
        })
        .sort((a, b) => Number(a.asked) - Number(b.asked) || Number(a.why === "late") - Number(b.why === "late") || b.amount - a.amount);
}

/** Shops that came regularly and have now let twice their usual time pass; a shop greeted today is left out. */
export function goneQuiet(home: Home): { shop: HomeShop; days: number }[] {
    return home.shops
        .flatMap((shop) => {
            if (!shop.last_list || !shop.usual_days || shop.greeted_on === home.today) return [];
            const days = daysAgo(home.today, shop.last_list);
            return days > shop.usual_days * 2 ? [{ shop, days }] : [];
        })
        .sort((a, b) => b.days - a.days);
}

export const SHOP_FILTERS = ["all", "ask", "trial", "over", "gone", "clean"] as const;
export type ShopFilter = (typeof SHOP_FILTERS)[number];
export const SHOP_SORTS = ["late", "most", "oldest", "name"] as const;
export type ShopSort = (typeof SHOP_SORTS)[number];

/** The shops each filter keeps. */
export function shopsBy(home: Home): Record<ShopFilter, HomeShop[]> {
    return {
        all: home.shops,
        ask: asksOfToday(home).map((a) => a.shop),
        trial: home.shops.filter((s) => s.trial_pieces > 0),
        over: home.shops.filter((s) => s.balance > s.debt_limit),
        gone: goneQuiet(home).map((g) => g.shop),
        clean: home.shops.filter((s) => s.balance <= 0),
    };
}

/** By name, owner, governorate or number, however the letters and digits are typed. */
export function matchesShop(shop: Pick<HomeShop, "name" | "contact" | "area" | "phone">, city: string, search: string): boolean {
    const asked = normalizeArabic(search).trim();
    if (!asked) return true;
    const digits = asked.replace(/\D/g, "");
    if (digits.length >= 3 && shop.phone?.includes(digits.replace(/^(00)?964/, "0"))) return true;
    const words = normalizeArabic([shop.name, shop.contact, shop.area, city].filter(Boolean).join(" "));
    return asked.split(/\s+/).every((word) => words.includes(word));
}

export function sortShops(shops: readonly HomeShop[], sort: ShopSort): HomeShop[] {
    const by: Record<ShopSort, (a: HomeShop, b: HomeShop) => number> = {
        late: (a, b) => b.late - a.late || b.balance - a.balance,
        most: (a, b) => b.balance - a.balance,
        oldest: (a, b) => (a.oldest ?? "9999").localeCompare(b.oldest ?? "9999"),
        name: (a, b) => a.name.localeCompare(b.name, "ar"),
    };
    return [...shops].sort(by[sort]);
}

export const owedInAll = (shops: readonly Pick<HomeShop, "balance">[]): number => shops.reduce((sum, s) => sum + Math.max(0, s.balance), 0);
