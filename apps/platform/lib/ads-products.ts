import { z } from "zod";
import { storePrice, type OfferProduct } from "@/lib/offers/offers-view";
import { addDaysToDayKey, baghdadDayStart } from "@/lib/order-window";

/**
 * What each Meta ad sells, and what that says about it: the most one order may
 * cost before that product loses money, and whether the ad is under it. The
 * merchant names the product once (ad_products); Fermi offers its guess first.
 */

// --- What an ad sells ----------------------------------------------------------

/** Meta id -> the product it sells; null when it sells the whole store. */
export type AdLinks = ReadonlyMap<string, string | null>;

export const adProductsSchema = z.array(z.object({ meta_id: z.string(), product_id: z.string().nullable() }));

export const adLinksOf = (rows: z.infer<typeof adProductsSchema>): AdLinks => new Map(rows.map((r) => [r.meta_id, r.product_id]));

/** An ad with what holds it, as the insights name them. */
export interface AdNode {
    adId: string;
    adName: string;
    adsetId: string;
    adsetName: string;
    campaignId: string;
}

export type Sells =
    /** `own`: named on this very row, not taken from the campaign or the ads. */
    | { kind: "product"; productId: string; own: boolean }
    | { kind: "store"; own: boolean }
    /** A campaign or ad set whose ads sell different things: no one limit fits it. */
    | { kind: "mixed" }
    | { kind: "unknown" };

const UNKNOWN: Sells = { kind: "unknown" };

/** The closest name wins: the row's own, then its ad set's, then its campaign's. */
function namedOn(ids: readonly string[], links: AdLinks): Sells {
    const at = ids.findIndex((id) => links.has(id));
    if (at < 0) return UNKNOWN;
    const productId = links.get(ids[at]) ?? null;
    return productId === null ? { kind: "store", own: at === 0 } : { kind: "product", productId, own: at === 0 };
}

const adSells = (ad: AdNode, links: AdLinks) => namedOn([ad.adId, ad.adsetId, ad.campaignId], links);

/**
 * What a campaign, ad set or ad sells. `above` are the ids that hold it,
 * closest first; `under` its ads. A campaign or ad set says what its ads say,
 * once every one of them says the same.
 */
export function sellsOf(row: { id: string; above: readonly string[]; under: readonly AdNode[] }, links: AdLinks): Sells {
    const named = namedOn([row.id, ...row.above], links);
    if (row.under.length === 0) return named;
    const below = row.under.map((ad) => adSells(ad, links));
    const answers = new Set(below.map((s) => (s.kind === "product" ? s.productId : s.kind)));
    if (answers.size > 1) return answers.has("unknown") && answers.size === 2 ? UNKNOWN : { kind: "mixed" };
    // An ad named on its own can sell something other than what holds it.
    const only = below[0];
    if (only.kind !== "product" && only.kind !== "store") return only;
    const same = named.kind === only.kind && (named.kind !== "product" || only.kind !== "product" || named.productId === only.productId);
    return same ? named : { ...only, own: false };
}

// --- Fermi's guess ---------------------------------------------------------------

type Named = Pick<OfferProduct, "id" | "name" | "short_name" | "is_archived" | "is_supply"> & { display_name?: string | null };

/** Letters and digits only, one space apart, so «Fusion | video_3» still says Fusion. */
const plain = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

const MIN_NAME = 3;

/**
 * The one product a name speaks of; "several" when it names more than one.
 * «Fusion Intense» is not also «Fusion»: a name inside a longer match is dropped.
 */
export function productNamedIn(text: string, products: readonly Named[]): string | "several" | null {
    const hay = plain(text);
    const hits: Array<{ id: string; name: string }> = [];
    for (const p of products) {
        if (p.is_archived || p.is_supply) continue;
        const name = [p.name, p.short_name, p.display_name]
            .map((n) => plain(n ?? ""))
            .filter((n) => n.trim().length >= MIN_NAME && hay.includes(n))
            .sort((a, b) => b.length - a.length)[0];
        if (name) hits.push({ id: p.id, name });
    }
    const outer = hits.filter((h) => !hits.some((o) => o.id !== h.id && o.name.length > h.name.length && o.name.includes(h.name)));
    if (outer.length === 0) return null;
    return outer.length === 1 ? outer[0].id : "several";
}

/** Orders that came through a campaign, by the first product in them. */
export type CampaignProducts = Readonly<Record<string, Readonly<Record<string, number>>>>;

const GUESS_MIN_ORDERS = 5;
const GUESS_MIN_SHARE = 0.7;

function productOrdered(counts: Readonly<Record<string, number>> | undefined, products: readonly Named[]): string | null {
    if (!counts) return null;
    const all = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const total = all.reduce((sum, [, n]) => sum + n, 0);
    const top = all[0];
    if (!top || total < GUESS_MIN_ORDERS || top[1] / total < GUESS_MIN_SHARE) return null;
    return products.some((p) => p.id === top[0] && !p.is_archived && !p.is_supply) ? top[0] : null;
}

export interface AdGuess {
    id: string;
    productId: string;
}

export interface GuessInput {
    campaigns: ReadonlyArray<{ campaignId: string; campaignName: string }>;
    ads: readonly AdNode[];
    links: AdLinks;
    products: readonly Named[];
    ordered: CampaignProducts;
}

/**
 * What Fermi thinks each unnamed ad sells: the product its name, its ad set's
 * or its campaign's speaks of, or the one nearly all of the campaign's orders
 * held. `rows` has the guess of every row that shows one; `save` is the
 * shortest way to say it all: one name on a campaign whose ads all agree, so
 * tomorrow's ads in it are named too.
 */
export function guessAdProducts({ campaigns, ads, links, products, ordered }: GuessInput): { rows: ReadonlyMap<string, string>; save: AdGuess[] } {
    const rows = new Map<string, string>();
    const save: AdGuess[] = [];
    const seen = new Map<string, string | "several" | null>();
    const inName = (text: string) => {
        const known = seen.get(text);
        if (known !== undefined) return known;
        const found = productNamedIn(text, products);
        seen.set(text, found);
        return found;
    };
    const guess = (names: readonly string[], campaignId: string): string | null => {
        for (const name of names) {
            const found = inName(name);
            if (found === "several") return null;
            if (found) return found;
        }
        return productOrdered(ordered[campaignId], products);
    };

    for (const c of campaigns) {
        if (links.has(c.campaignId)) continue;
        const inside = ads.filter((a) => a.campaignId === c.campaignId);
        const guesses = inside.map((ad) => (adSells(ad, links).kind === "unknown" ? guess([ad.adName, ad.adsetName, c.campaignName], c.campaignId) : null));
        const first = inside.length === 0 ? guess([c.campaignName], c.campaignId) : guesses[0];
        if (first !== null && guesses.every((g) => g === first)) {
            rows.set(c.campaignId, first);
            save.push({ id: c.campaignId, productId: first });
            for (const ad of inside) rows.set(ad.adId, first).set(ad.adsetId, first);
            continue;
        }
        inside.forEach((ad, i) => {
            const productId = guesses[i];
            if (productId === null) return;
            rows.set(ad.adId, productId);
            save.push({ id: ad.adId, productId });
        });
    }
    return { rows, save };
}

// --- The most an order may cost -----------------------------------------------------

export const adLimitsSchema = z.array(
    z
        .object({
            product_id: z.string().nullable(),
            ended: z.coerce.number(),
            paid: z.coerce.number(),
            refused: z.coerce.number(),
            cancelled: z.coerce.number(),
            uncosted: z.coerce.number(),
            kept: z.coerce.number(),
        })
        .transform(({ product_id, ...counts }) => ({ productId: product_id, ...counts })),
);

/** How the orders that held a product ended (productId null: the whole store); product_ad_limits. */
export type EndedOrders = z.infer<typeof adLimitsSchema>[number];

/** Fewer orders than this say little about how often a product comes back. */
export const ENOUGH_ENDED = 10;

export type AdLimit =
    /** From the product's own orders. */
    | { kind: "measured"; amount: number; from: EndedOrders }
    /** Too few of its own: its profit, with the store's share of orders that end paid. */
    | { kind: "estimate"; amount: number; paidShare: number }
    | { kind: "noCost" }
    | { kind: "tooFew" };

/** Profit of the paid orders spread over every order that ended: the refused and the cancelled cost an ad too. */
function measured(row: EndedOrders): AdLimit {
    const costed = row.paid - row.uncosted;
    if (row.paid > 0 && costed <= 0) return { kind: "noCost" };
    // Paid orders whose cost nobody typed are taken to have earned what the others did.
    const kept = costed > 0 ? (row.kept * row.paid) / costed : row.kept;
    return { kind: "measured", amount: Math.round(kept / row.ended), from: row };
}

type Priced = Pick<OfferProduct, "price" | "website_price" | "cost"> & { variants?: ReadonlyArray<{ cost?: number | null }> };

function unitCost(p: Priced): number | null {
    if (p.cost != null && p.cost > 0) return p.cost;
    const sizes = (p.variants ?? []).map((v) => v.cost ?? 0);
    return sizes.length > 0 && sizes.every((c) => c > 0) ? sizes.reduce((sum, c) => sum + c, 0) / sizes.length : null;
}

/** The most an order brought by an ad may cost before it loses money; `product` null for an ad of the whole store. */
export function adLimit(product: Priced | null, own: EndedOrders | undefined, store: EndedOrders | undefined): AdLimit {
    if (own && own.ended >= ENOUGH_ENDED) return measured(own);
    if (product === null) return { kind: "tooFew" };
    const cost = unitCost(product);
    if (cost === null) return { kind: "noCost" };
    if (!store || store.ended < ENOUGH_ENDED) return { kind: "tooFew" };
    const paidShare = store.paid / store.ended;
    return { kind: "estimate", amount: Math.round((storePrice(product) - cost) * paidShare), paidShare };
}

// --- Is the ad worth it ------------------------------------------------------------

/** "silent": it spent plenty and no order of it was seen. */
export type AdVerdict = "winning" | "losing" | "silent" | "early";

export interface AdReading {
    /** What one order cost; null before the first one. */
    cost: number | null;
    verdict: AdVerdict;
}

/** Below this many orders one more or one less turns the answer around. */
const ENOUGH_ORDERS = 3;
/** With fewer, an ad is judged only once it spent this many limits past its orders. */
const PLAINLY_LOSING = 2;

export interface AdOrders {
    spendIqd: number;
    /** Purchases Meta counted. */
    results: number;
    /** Orders whose link named the ad; null when no link does. */
    placed: number | null;
    /** Whether its orders are counted at all, by Meta or by the links: only then does none mean none. */
    counted: boolean;
}

/**
 * Meta's purchases say how many orders an ad brought; the shop's own links do
 * when Meta counted none. Null when nobody counts them: an ad that sells in
 * messages, or through a link with no id, is not a losing one.
 */
export function readAd(ad: AdOrders, limit: number): AdReading | null {
    const orders = ad.results > 0 ? ad.results : (ad.placed ?? 0);
    if (orders === 0 && !ad.counted) return null;
    const cost = orders > 0 ? Math.round(ad.spendIqd / orders) : null;
    if (orders >= ENOUGH_ORDERS && cost !== null) return { cost, verdict: cost <= limit ? "winning" : "losing" };
    const allowance = PLAINLY_LOSING * Math.max(limit, 0) * Math.max(orders, 1);
    if (ad.spendIqd <= 0 || ad.spendIqd <= allowance) return { cost, verdict: "early" };
    return { cost, verdict: orders > 0 ? "losing" : "silent" };
}

/** By this hour in Baghdad an ad that runs has spent something. */
const MORNING_HOUR = 8;

/**
 * The day an ad must have spent on to be running now: today once this
 * morning's numbers are in; yesterday before that, or when they stopped
 * coming. The same rule as ads_live_products.
 */
export function adRunningSince(today: string, lastSyncedAt: string | null): string {
    const morning = baghdadDayStart(today) + MORNING_HOUR * 3_600_000;
    return lastSyncedAt !== null && Date.parse(lastSyncedAt) >= morning ? today : addDaysToDayKey(today, -1);
}

// --- An ad that runs while its stock ends --------------------------------------------

export const adsLowStockSchema = z.array(
    z
        .object({
            product_id: z.string(),
            name: z.string(),
            image_url: z.string().nullable(),
            pieces: z.number(),
            closed: z.boolean(),
            days_left: z.number(),
            ad_ids: z.array(z.string()),
            coming: z.coerce.number(),
            coming_on: z.string().nullable(),
            sell_unit: z.string().nullable(),
            unit_step: z.coerce.number().nullable(),
        })
        .transform((r) => ({
            productId: r.product_id,
            name: r.name,
            imageUrl: r.image_url,
            /** What the store can still sell; 0 once it is closed. */
            pieces: r.pieces,
            /** Marked sold out in the store: no order can be made. */
            closed: r.closed,
            daysLeft: r.days_left,
            adIds: r.ad_ids,
            coming: r.coming,
            comingOn: r.coming_on,
            unit: { sell_unit: r.sell_unit, unit_step: r.unit_step },
        })),
);

export type AdLowStock = z.infer<typeof adsLowStockSchema>[number];
