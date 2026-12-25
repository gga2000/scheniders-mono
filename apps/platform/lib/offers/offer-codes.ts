// =====================================================================
// Codes, links and partners: the shapes the pages read, and their rules
// =====================================================================
// A code (public.offer_codes) opens one offer, belongs to a creator or
// partner, or both. The database counts everything (uses, orders, what a
// partner earned); nothing here adds up money the database did not send,
// except the "what stays with you" figure shown while a deal is written.
// =====================================================================
import { z } from "zod";
import { NEW_DRAFT, type BuilderOfferRow, type OfferDraft } from "./builder-model";
import { rewardWords } from "./builder-words";

export const codeRowSchema = z.object({
    id: z.string(),
    code: z.string(),
    kind: z.enum(["code", "link"]),
    label: z.string().nullable(),
    offer_id: z.string().nullable(),
    partner_id: z.string().nullable(),
    batch_id: z.string().nullable(),
    landing_product_id: z.string().nullable(),
    is_active: z.boolean(),
    ends_at: z.string().nullable(),
    max_uses: z.number().nullable(),
    once_per_phone: z.boolean(),
    created_at: z.string(),
});
export type CodeRow = z.infer<typeof codeRowSchema>;

export const codeStatSchema = z.object({
    code_id: z.string(),
    visits: z.number(),
    used: z.number(),
    orders: z.number(),
    delivered: z.number(),
    open: z.number(),
    returned: z.number(),
    cancelled: z.number(),
    sales: z.number(),
    saved: z.number(),
});
export type CodeStat = z.infer<typeof codeStatSchema>;

export const codeFlagSchema = z.object({
    code_id: z.string(),
    flag: z.enum(["refused", "phone", "own"]),
    n: z.number(),
    of_total: z.number().nullable(),
    shop_percent: z.number().nullable(),
    phone: z.string().nullable(),
});
export type CodeFlag = z.infer<typeof codeFlagSchema>;

export const PLATFORMS = ["instagram", "tiktok", "snapchat", "youtube", "facebook", "telegram", "other"] as const;
export type Platform = (typeof PLATFORMS)[number];
export type CommissionKind = "fixed" | "percent";

export const partnerSchema = z.object({
    id: z.string(),
    name: z.string(),
    platform: z.enum(PLATFORMS).nullable(),
    handle: z.string().nullable(),
    phone: z.string().nullable(),
    commission_kind: z.enum(["fixed", "percent"]),
    commission_value: z.number(),
    is_active: z.boolean(),
    created_at: z.string(),
});
export type Partner = z.infer<typeof partnerSchema>;

export const balanceSchema = z.object({
    partner_id: z.string(),
    visits: z.number(),
    delivered: z.number(),
    open: z.number(),
    returned: z.number(),
    cancelled: z.number(),
    sales: z.number(),
    earned: z.number(),
    waiting: z.number(),
    paid: z.number(),
    owed: z.number(),
});
export type Balance = z.infer<typeof balanceSchema>;

export const statementOrderSchema = z.object({
    order_id: z.string(),
    order_no: z.string().nullable(),
    placed_at: z.string(),
    delivered_at: z.string().nullable(),
    code_id: z.string(),
    outcome: z.enum(["delivered", "open", "returned", "cancelled"]),
    own_order: z.boolean(),
    base: z.number(),
    commission: z.number(),
});
export type StatementOrder = z.infer<typeof statementOrderSchema>;

export const paymentSchema = z.object({
    id: z.string(),
    amount_iqd: z.number(),
    paid_on: z.string(),
    note: z.string().nullable(),
    voided_at: z.string().nullable(),
    created_at: z.string(),
});
export type PartnerPayment = z.infer<typeof paymentSchema>;

const NO_STAT: Omit<CodeStat, "code_id"> = { visits: 0, used: 0, orders: 0, delivered: 0, open: 0, returned: 0, cancelled: 0, sales: 0, saved: 0 };

/** One line of the codes page: a code, a link, or a whole batch of one-use codes. */
export interface CodeLine {
    key: string;
    kind: "code" | "link" | "batch";
    codes: CodeRow[];
    /** The code the line is about; a batch's first. */
    first: CodeRow;
    stat: Omit<CodeStat, "code_id">;
    state: CodeState;
}
export type CodeState = "live" | "off" | "ended" | "used_up";

/** What the merchant calls it: a code by itself, a link or a batch by its name. */
export const lineName = ({ kind, first }: Pick<CodeLine, "kind" | "first">): string => (kind === "code" ? first.code : (first.label ?? first.code));

/** Does the line hold these letters: in a code, its name or its partner's? */
export function lineMatches(line: CodeLine, partnerName: string | undefined, find: string): boolean {
    const text = find.trim().toLowerCase();
    return [line.first.label, partnerName, ...line.codes.map((c) => c.code)].some((s) => s?.toLowerCase().includes(text));
}

export function codeState(row: CodeRow, used: number, now: number): CodeState {
    if (!row.is_active) return "off";
    if (row.ends_at && Date.parse(row.ends_at) <= now) return "ended";
    if (row.max_uses !== null && used >= row.max_uses) return "used_up";
    return "live";
}

/** The codes as lines, newest first; a batch is one line with its sums. */
export function codeLines(rows: readonly CodeRow[], stats: readonly CodeStat[], now: number): CodeLine[] {
    const byCode = new Map(stats.map((s) => [s.code_id, s]));
    const groups = new Map<string, CodeRow[]>();
    for (const row of rows) {
        const key = row.batch_id ?? row.id;
        groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    return [...groups]
        .map(([key, codes]): CodeLine => {
            const first = codes[0];
            const stat = { ...NO_STAT };
            for (const c of codes) {
                const s = byCode.get(c.id);
                if (!s) continue;
                for (const k of Object.keys(stat) as Array<keyof typeof stat>) stat[k] += s[k];
            }
            const states = codes.map((c) => codeState(c, byCode.get(c.id)?.used ?? 0, now));
            // A batch runs while any of its codes still can.
            const state = states.includes("live") ? "live" : states[0];
            return { key, kind: first.batch_id ? "batch" : first.kind, codes, first, stat, state };
        })
        .sort((a, b) => b.first.created_at.localeCompare(a.first.created_at));
}

/** No 0/O, 1/I/L: a shopper reads these off a card or a message. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const BATCH_MAX = 500;

export function randomCode(length = 8): string {
    // Bytes past the last whole multiple are skipped, so every letter is as likely.
    const limit = 256 - (256 % ALPHABET.length);
    let out = "";
    while (out.length < length) {
        for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
            if (byte < limit && out.length < length) out += ALPHABET[byte % ALPHABET.length];
        }
    }
    return out;
}

export function randomCodes(count: number, prefix = ""): string[] {
    const codes = new Set<string>();
    while (codes.size < count) codes.add(prefix ? `${prefix}-${randomCode(6)}` : randomCode());
    return [...codes];
}

export const CODE_PATTERN = /^[A-Za-z0-9_-]{2,40}$/;
/** What the merchant types, as a code can be: English letters, digits, - and _. */
export const cleanCode = (text: string): string =>
    text
        .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
        .replace(/\s+/g, "-")
        .replace(/[^A-Za-z0-9_-]/g, "")
        .slice(0, 40)
        .toUpperCase();

/** The link that carries a code: opening it turns the code on. */
export const codeLink = (storeUrl: string, code: string): string => `${storeUrl.replace(/\/$/, "")}/o/${code}`;

/** What a new code gives: an offer the shop made, a new simple one, or
 *  nothing (a partner's code or an ad link can only count who came). */
export type Give = { kind: "offer"; offerId: string } | { kind: "percent" | "order_amount"; value: number | null } | { kind: "free_delivery" } | { kind: "none" };

/** The simple offer a give makes; null when it makes none. */
export function giveDraft(give: Give): OfferDraft | null {
    if (give.kind === "none" || give.kind === "offer") return null;
    return {
        ...NEW_DRAFT,
        minSubtotalIqd: null,
        access: "key",
        rewardKind: give.kind,
        rewardValue: give.kind === "free_delivery" ? null : give.value,
    };
}

/** Is it only a discount behind a code: the whole store, with no condition,
 *  limit or dates? Codes that give the same thing share one such offer. */
export function isPlainKeyOffer(o: BuilderOfferRow): boolean {
    return (
        o.access === "key" &&
        o.scope_kind === "store" &&
        !o.min_subtotal_iqd &&
        !o.min_pieces &&
        !o.governorates?.length &&
        !o.starts_at &&
        !o.ends_at &&
        o.max_orders === null &&
        !o.once_per_phone
    );
}

/** The offer a code opens, as the choice that makes it. */
export function giveOf(offer: BuilderOfferRow | undefined): Give {
    if (!offer) return { kind: "none" };
    if (isPlainKeyOffer(offer)) {
        if (offer.reward_kind === "free_delivery") return { kind: "free_delivery" };
        if (offer.reward_kind === "percent" || offer.reward_kind === "order_amount") return { kind: offer.reward_kind, value: offer.reward_value };
    }
    return { kind: "offer", offerId: offer.id };
}

/** What a code opens in the database: an offer the shop has, a new one, or none. */
export type CodeOffer = { id: string } | { draft: OfferDraft; name: string } | null;

/** The offer a give needs. A simple discount the shop already has is used
 *  again, so ten codes for 10% are one offer on the Offers page. */
export function offerForGive(give: Give, offers: readonly BuilderOfferRow[], t: (key: string, vars?: Record<string, string | number>) => string): CodeOffer {
    if (give.kind === "offer") return { id: give.offerId };
    const draft = giveDraft(give);
    if (!draft) return null;
    const same = offers.find((o) => o.is_active && isPlainKeyOffer(o) && o.reward_kind === draft.rewardKind && o.reward_value === draft.rewardValue);
    return same ? { id: same.id } : { draft, name: rewardWords(draft, t) };
}

/** The simple discounts that only these codes open: they can go with them. */
export function offersLeftBehind(leaving: readonly CodeRow[], codes: readonly CodeRow[], offers: readonly BuilderOfferRow[]): BuilderOfferRow[] {
    const going = new Set(leaving.map((c) => c.id));
    const theirs = new Set(leaving.map((c) => c.offer_id));
    const kept = new Set(codes.filter((c) => !going.has(c.id)).map((c) => c.offer_id));
    return offers.filter((o) => theirs.has(o.id) && !kept.has(o.id) && isPlainKeyOffer(o));
}

export function giveOk(give: Give): boolean {
    if (give.kind === "offer") return give.offerId !== "";
    if (give.kind === "none" || give.kind === "free_delivery") return true;
    return give.value !== null && give.value > 0 && (give.kind !== "percent" || give.value <= 99);
}

export interface Commission {
    kind: CommissionKind;
    value: number | null;
}
/** offer_partners_commission_chk. */
export const COMMISSION_MOST: Record<CommissionKind, number> = { fixed: 10_000_000, percent: 90 };
export const commissionOk = (c: Commission): boolean => c.value !== null && c.value >= 0 && c.value <= COMMISSION_MOST[c.kind];

/** A partner's share of one order: of the goods the shopper paid for, after
 *  the discount and without delivery (public.partner_commission). */
export const commissionOf = (c: Commission, goods: number): number =>
    c.value === null || goods <= 0 ? 0 : Math.min(goods, c.kind === "fixed" ? c.value : Math.round((goods * c.value) / 100));

export interface DealProduct {
    price: number;
    cost: number;
}
export interface DealFigures {
    /** The order the figures are for. */
    price: number;
    shopperSaves: number;
    partnerGets: number;
    kept: number;
}

/** Does every order get this same discount? An offer on some products, behind
 *  a condition or with its own price has no single figure per order. */
export const sameOnEveryOrder = (d: OfferDraft): boolean =>
    d.scopeKind === "store" && !d.minSubtotalIqd && !d.minPieces && d.governorates.length === 0 && (d.rewardKind === "percent" || d.rewardKind === "order_amount" || d.rewardKind === "free_delivery");

/**
 * One delivered order of one piece at the shop's middle price: what the
 * shopper saves, what the partner gets, what stays with the shop. The other
 * costs of an order are in the last figure and never named. No offer = the
 * code only counts, no commission = it is nobody's. Null when no product has
 * a saved cost.
 */
export function dealFigures(products: readonly DealProduct[], offer: Pick<OfferDraft, "rewardKind" | "rewardValue"> | null, commission: Commission | null, perOrderIqd: number, deliveryFeeIqd: number): DealFigures | null {
    const known = products.filter((p) => p.price > 0 && p.cost > 0).sort((a, b) => a.price - b.price);
    const p = known[Math.floor((known.length - 1) / 2)];
    if (!p) return null;
    const value = offer?.rewardValue ?? 0;
    const off = offer?.rewardKind === "percent" ? Math.ceil((p.price * value) / 100 / 250) * 250 : offer?.rewardKind === "order_amount" ? value : 0;
    const discount = Math.min(p.price, off);
    const delivery = offer?.rewardKind === "free_delivery" ? deliveryFeeIqd : 0;
    const goods = p.price - discount;
    const partnerGets = commission ? commissionOf(commission, goods) : 0;
    return { price: p.price, shopperSaves: discount + delivery, partnerGets, kept: goods - p.cost - perOrderIqd - delivery - partnerGets };
}

const NO_BALANCE: Omit<Balance, "partner_id"> = { visits: 0, delivered: 0, open: 0, returned: 0, cancelled: 0, sales: 0, earned: 0, waiting: 0, paid: 0, owed: 0 };

/** Partners with their balances, the most owed first. One who stopped (no
 *  running code) and is owed nothing goes last. */
export function sortPartners(partners: readonly Partner[], balances: readonly Balance[], codes: readonly CodeRow[]): Array<{ partner: Partner; balance: Balance }> {
    const of = new Map(balances.map((b) => [b.partner_id, b]));
    const running = new Set(codes.filter((c) => c.is_active).map((c) => c.partner_id));
    const done = ({ partner, balance }: { partner: Partner; balance: Balance }) => Number(!running.has(partner.id) && balance.owed <= 0);
    return partners
        .map((partner) => ({ partner, balance: of.get(partner.id) ?? { ...NO_BALANCE, partner_id: partner.id } }))
        .sort((a, b) => done(a) - done(b) || b.balance.owed - a.balance.owed || b.balance.sales - a.balance.sales);
}

/** The page's figures. What was paid ahead to one partner never hides what
 *  another is owed. */
export function partnerTotals(balances: readonly Balance[]): Pick<Balance, "owed" | "waiting" | "paid" | "sales" | "open" | "delivered"> {
    const total = { owed: 0, waiting: 0, paid: 0, sales: 0, open: 0, delivered: 0 };
    for (const b of balances) {
        total.owed += Math.max(0, b.owed);
        total.waiting += b.waiting;
        total.paid += b.paid;
        total.sales += b.sales;
        total.open += b.open;
        total.delivered += b.delivered;
    }
    return total;
}

/** The statement as a message the merchant can send the partner: numbers of
 *  their own orders only, never a customer's name or phone. */
export function statementText(
    t: (key: string, vars?: Record<string, string | number>) => string,
    partner: Pick<Partner, "name">,
    b: Pick<Balance, "delivered" | "open" | "earned" | "paid" | "owed">,
    orders: readonly StatementOrder[],
    money: (n: number) => string,
    day: (iso: string) => string,
): string {
    return [
        t("offers.pt.st.title", { name: partner.name }),
        "",
        t("offers.pt.st.delivered", { n: b.delivered }),
        t("offers.pt.st.earned", { v: money(b.earned) }),
        t("offers.pt.st.paid", { v: money(b.paid) }),
        t("offers.pt.st.owed", { v: money(b.owed) }),
        ...(b.open > 0 ? [t("offers.pt.st.open", { n: b.open })] : []),
        "",
        ...orders.filter((o) => o.outcome === "delivered" && o.commission > 0).map((o) => `${day(o.delivered_at ?? o.placed_at)} · ${o.order_no ?? ""} · ${money(o.commission)}`),
    ].join("\n");
}
