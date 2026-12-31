import { randomUUID } from "node:crypto";
import { db, rows, storeUrl } from "./backend";
import type { Product, Shop } from "./shop";

/** Opens «الجملة» for a shop, as Fermi does by hand. */
export async function sellWholesale(shop: Shop): Promise<void> {
    await rows(db.from("tenants").update({ wholesale_on: true }).eq("id", shop.id).select("id"));
}

interface Answer {
    ok: boolean;
    id: string;
    reason?: string;
}

/** Asks the database as the shop's owner, so every rule applies. */
async function asOwner(shop: Shop, name: string, params: object): Promise<Answer> {
    const answer: Answer = await rows(shop.owner.api.rpc(name, { p_tenant_id: shop.id, ...params }));
    if (!answer.ok) throw new Error(`${name} refused: ${answer.reason}`);
    return answer;
}

export interface Buyer {
    id: string;
    name: string;
}

/** A shop that buys from this one. `owes` is what it owed before Fermi, `since` days ago. */
export async function addBuyer(shop: Shop, buyer: { name: string; contact?: string; city?: string; area?: string; phone?: string; big?: boolean; limit?: number; owes?: number; since?: number }): Promise<Buyer> {
    const id = randomUUID();
    await asOwner(shop, "wholesale_save_shop", {
        p_shop: {
            id, name: buyer.name, contact: buyer.contact ?? "", city: buyer.city ?? "BGD", area: buyer.area ?? "", phone: buyer.phone ?? "",
            level: buyer.big ? "big" : "small", debt_limit: buyer.limit ?? 1_500_000, open_amount: buyer.owes ?? 0, open_days: buyer.since ?? 0,
        },
    });
    return { id, name: buyer.name };
}

/** Puts a move on an earlier day: the app itself writes only today. */
async function happened(moveId: string, daysAgo: number): Promise<void> {
    if (!daysAgo) return;
    const move: { day: string; due_on: string | null } = await rows(db.from("wholesale_moves").select("day, due_on").eq("id", moveId).single());
    const earlier = (day: string) => new Date(Date.parse(day) - daysAgo * 86_400_000).toISOString().slice(0, 10);
    const day = earlier(move.day);
    await rows(db.from("wholesale_moves").update({ day, at: `${day}T11:00:00Z`, due_on: move.due_on && earlier(move.due_on) }).eq("id", moveId).select("id"));
}

export async function haveList(shop: Shop, buyer: Buyer, lines: { good: Product; qty: number; price: number }[], { daysAgo = 0, due = 14, off = 0, stage = "pack", trial = false } = {}): Promise<string> {
    const id = randomUUID();
    await asOwner(shop, "wholesale_save_list", {
        p_list: { id, shop_id: buyer.id, lines: lines.map(({ good, qty, price }) => ({ product_id: good.id, variant_id: null, qty, price, keep: null })), off, note: "", due_days: trial ? 0 : due, carrier: "driver", pay: null, trial },
    });
    await happened(id, daysAgo);
    if (stage !== "pack") await asOwner(shop, "wholesale_set_stage", { p_move_id: id, p_stage: stage });
    return id;
}

export async function havePayment(shop: Shop, buyer: Buyer, amount: number, { daysAgo = 0, method = "cash" } = {}): Promise<string> {
    const id = randomUUID();
    await asOwner(shop, "wholesale_save_payment", { p_id: id, p_shop_id: buyer.id, p_amount: amount, p_method: method });
    await happened(id, daysAgo);
    return id;
}

export async function haveReturn(shop: Shop, buyer: Buyer, good: Product, qty: number, daysAgo = 0): Promise<string> {
    const id = randomUUID();
    await asOwner(shop, "wholesale_save_return", { p_id: id, p_shop_id: buyer.id, p_lines: [{ product_id: good.id, variant_id: null, qty }] });
    await happened(id, daysAgo);
    return id;
}

/** Counts the goods on trial at a shop: `left` pieces of each still stand there, the rest were sold. */
export async function haveCount(shop: Shop, buyer: Buyer, left: number): Promise<string> {
    const id = randomUUID();
    const { trial }: { trial: { item_ref: string; pieces: number }[] } = await rows(shop.owner.api.rpc("wholesale_account", { p_tenant_id: shop.id, p_shop_id: buyer.id }));
    await asOwner(shop, "wholesale_save_count", { p_id: id, p_shop_id: buyer.id, p_items: trial.map(({ item_ref, pieces }) => ({ item_ref, had: pieces, left: Math.min(left, pieces) })) });
    return id;
}

/** Writes the day's dollar, or the one of an earlier day. `from` is the one before it. */
export async function haveRate(shop: Shop, rate: number, { from = null, daysAgo = 0 }: { from?: number | null; daysAgo?: number } = {}): Promise<void> {
    const id = randomUUID();
    await asOwner(shop, "wholesale_save_rate", { p_id: id, p_rate: rate, p_from: from });
    if (daysAgo) await rows(db.from("wholesale_rates").update({ at: new Date(Date.now() - daysAgo * 86_400_000).toISOString() }).eq("id", id).select("id"));
}

/** Opens a shop's own page in the store and gives its address. */
export async function openLink(shop: Shop, buyer: Buyer, sent = false): Promise<{ url: string; code: string }> {
    await asOwner(shop, "wholesale_set_link", { p_shop_id: buyer.id, p_what: "open" });
    if (sent) await asOwner(shop, "wholesale_set_link", { p_shop_id: buyer.id, p_what: "sent" });
    const { link_code: code }: { link_code: string } = await rows(db.from("wholesale_shops").select("link_code").eq("id", buyer.id).single());
    return { url: storeUrl(shop.slug, `/w/${code}`), code };
}

/** A list the shop sends from its own page, at the prices that stand there. */
export async function haveAsk(shop: Shop, code: string, lines: { good: Product; qty: number }[], note = ""): Promise<string> {
    const id = randomUUID();
    const link = { p_tenant_id: shop.id, p_code: code };
    const page: { bulk_dozens: number; goods: { product_id: string; price: number; bulk_price: number }[] } = await rows(db.rpc("wholesale_link_open", link));
    const items = lines.map(({ good, qty }) => {
        const shown = page.goods.find((g) => g.product_id === good.id);
        if (!shown) throw new Error(`${good.name} is not on the shop's page`);
        return { product_id: good.id, variant_id: null, qty, price: qty >= page.bulk_dozens * 12 ? shown.bulk_price : shown.price };
    });
    const answer: Answer = await rows(db.rpc("wholesale_link_ask", { ...link, p_id: id, p_items: items, p_note: note }));
    if (!answer.ok) throw new Error(`wholesale_link_ask refused: ${answer.reason}`);
    return id;
}

/** What he owes a supplier, with or without the goods it was for. `due` is in days from today; `daysAgo` is the day on the paper. */
export async function haveBill(shop: Shop, bill: { from: string; total: number; dollar?: number; due?: number | null; daysAgo?: number; paid?: number; lines?: { good: Product; qty: number; unit: number }[]; shipping?: number; customs?: number; work?: number }): Promise<string> {
    const id = randomUUID();
    const day = (ahead: number) => new Date(Date.now() + 3 * 3_600_000 + ahead * 86_400_000).toISOString().slice(0, 10);
    await asOwner(shop, "wholesale_save_bill", {
        p_bill: {
            id, supplier: bill.from, day: day(-(bill.daysAgo ?? 0)), currency: bill.dollar ? "usd" : "iqd", rate: bill.dollar ?? null, total: bill.total, due_on: typeof bill.due === "number" ? day(bill.due) : null, note: "",
            shipping: bill.shipping ?? 0, customs: bill.customs ?? 0, work: bill.work ?? 0, spread: "value", paid: bill.paid ? { id: randomUUID(), amount: bill.paid } : null,
            lines: (bill.lines ?? []).map(({ good, qty, unit }) => ({ product_id: good.id, variant_id: null, name: good.name, qty, unit, made: false })),
        },
    });
    return id;
}

/** The cash in his hand now, and what the single sales leave there a day. */
export async function haveCash(shop: Shop, now: number, daily = 0): Promise<void> {
    await asOwner(shop, "wholesale_set_cash", { p_amount: now, p_daily: daily });
}
