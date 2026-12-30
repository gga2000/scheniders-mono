import { randomUUID } from "node:crypto";
import { db, rows } from "./backend";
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

export async function haveList(shop: Shop, buyer: Buyer, lines: { good: Product; qty: number; price: number }[], { daysAgo = 0, due = 14, off = 0, stage = "pack" } = {}): Promise<string> {
    const id = randomUUID();
    await asOwner(shop, "wholesale_save_list", {
        p_list: { id, shop_id: buyer.id, lines: lines.map(({ good, qty, price }) => ({ product_id: good.id, variant_id: null, qty, price, keep: null })), off, note: "", due_days: due, carrier: "driver", pay: null },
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
