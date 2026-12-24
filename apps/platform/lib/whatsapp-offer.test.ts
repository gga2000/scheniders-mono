import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordingSupabase, recorded, resetRecording, respond, type RecordedQuery } from "@/lib/__fixtures__/recording-supabase";
import type { SupabaseClient } from "@supabase/supabase-js";
import { OFFER_CHECK } from "@/lib/orders/offer-check";
import { parseInteraktInbound } from "@/lib/interakt-inbound";
import { acceptWhatsAppOffer, decideOffer, pickQuote, type OfferOrder, type WhatsAppOfferQuote } from "./whatsapp-offer";

/*
 * Audit OR-1: «تأكيد بالخصم» confirmed the order and forgot the discount, so
 * the courier asked for the full price. The tap must apply the quoted price,
 * once, and never to an order that is not the one quoted.
 */

const TENANT = "22222222-2222-4222-8222-222222222222";
const quote: WhatsAppOfferQuote = { order_price: 40000, order_discount: 0, delivery_fee: 5000, offered_price: 36000 };

function order(over: Partial<OfferOrder> = {}): OfferOrder {
    return {
        id: "o1", status: "contacted", version: 3, price: 40000, discount_amount: 0, delivery_fee: 5000, payment_status: "cod",
        is_gift: false, payer: null, is_return: false, is_replacement: false, deleted_at: null, attention_reasons: null, ...over,
    };
}

describe("decideOffer", () => {
    it("applies exactly the quoted price and records the rest as discount", () => {
        expect(decideOffer(order(), quote)).toEqual({ kind: "apply", patch: { price: 36000, discount_amount: 4000 } });
    });

    it("keeps a discount that was already on the order when it was quoted", () => {
        const q = { order_price: 35000, order_discount: 5000, delivery_fee: 5000, offered_price: 31500 };
        expect(decideOffer(order({ price: 35000, discount_amount: 5000 }), q)).toEqual({ kind: "apply", patch: { price: 31500, discount_amount: 8500 } });
    });

    it("does nothing when staff already typed the promised price, or lower", () => {
        expect(decideOffer(order({ price: 36000, discount_amount: 4000 }), quote).kind).toBe("honoured");
        expect(decideOffer(order({ price: 30000, discount_amount: 10000 }), quote).kind).toBe("honoured");
    });

    it.each([
        ["a smaller discount typed since", { price: 38000, discount_amount: 2000 }],
        ["another item added since", { price: 60000 }],
        ["an item removed since, even when now cheaper", { price: 20000 }],
        ["a new delivery fee", { delivery_fee: 8000 }],
        ["a paid order", { payment_status: "prepaid" }],
        ["a gift the sender pays for", { is_gift: true, payer: "sender" }],
        ["a replacement", { is_replacement: true }],
    ])("leaves %s to a person", (_name, over) => {
        expect(decideOffer(order(over), quote).kind).toBe("flag");
    });

    it("leaves an offer whose price was never saved to a person", () => {
        expect(decideOffer(order(), null).kind).toBe("flag");
    });
});

describe("pickQuote", () => {
    const sent = (id: string | null, offered: number) => ({ interakt_message_id: id, payload: { offer: { ...quote, offered_price: offered } } });

    it("takes the message the customer tapped, not the newest", () => {
        expect(pickQuote([sent("b", 34000), sent("a", 36000)], ["a"])?.offered_price).toBe(36000);
    });
    it("takes the only price when the tap does not name a message", () => {
        expect(pickQuote([sent("b", 36000), sent("a", 36000)], [])?.offered_price).toBe(36000);
    });
    it("refuses to guess between two prices", () => {
        expect(pickQuote([sent("b", 34000), sent("a", 36000)], ["other"])).toBeNull();
    });
    it("ignores a send logged before prices were saved", () => {
        expect(pickQuote([{ interakt_message_id: "a", payload: { templateType: "discount" } }], ["a"])).toBeNull();
    });
});

describe("acceptWhatsAppOffer", () => {
    let row: OfferOrder;
    let inbound: unknown[];
    let raceOnce: (() => void) | null;

    const arg = (q: RecordedQuery, op: string) => q.ops.find((o) => o.op === op)?.args[0] as Record<string, unknown> | undefined;
    const eq = (q: RecordedQuery, column: string) => q.ops.find((o) => o.op === "eq" && o.args[0] === column)?.args[1];
    const payload = parseInteraktInbound({ type: "message_api_clicked", data: { message: { id: "msg-1", button_text: "تأكيد بالخصم" } } });
    const tap = () => acceptWhatsAppOffer(recordingSupabase as unknown as SupabaseClient, { order: { id: "o1", order_id: "1001" }, tenantId: TENANT, phone: "9647700000000", payload });
    const updates = () => recorded.filter((q) => q.target === "orders" && arg(q, "update")).map((q) => arg(q, "update"));
    const history = () => recorded.filter((q) => q.target === "order_status_history").map((q) => arg(q, "insert"));

    beforeEach(() => {
        resetRecording();
        row = order();
        inbound = [];
        raceOnce = null;
        // A tiny orders table: an update lands only on the version it read.
        respond((q) => {
            if (q.target === "orders") {
                const patch = arg(q, "update");
                if (!patch) return { data: { ...row }, error: null };
                raceOnce?.();
                raceOnce = null;
                if (eq(q, "version") !== row.version || eq(q, "status") !== row.status || eq(q, "tenant_id") !== TENANT) return { data: [], error: null };
                row = { ...row, ...patch, version: row.version + 1 } as OfferOrder;
                return { data: [{ id: row.id }], error: null };
            }
            if (q.target === "whatsapp_logs") {
                const insert = arg(q, "insert");
                if (insert) inbound.push(insert);
                if (insert) return { data: null, error: null };
                return { data: eq(q, "direction") === "outbound" ? [{ interakt_message_id: "msg-1", payload: { offer: quote } }] : inbound, error: null };
            }
            return { data: null, error: null };
        });
    });
    afterEach(() => vi.restoreAllMocks());

    it("confirms the order at the quoted price in one write", async () => {
        expect(await tap()).toEqual({ confirmed: true, outcome: "apply" });
        expect(row).toMatchObject({ status: "confirmed", price: 36000, discount_amount: 4000 });
        expect(updates()).toHaveLength(1);
        expect(history()).toMatchObject([{ from_status: "contacted", to_status: "confirmed", tenant_id: TENANT }]);
    });

    it("a second tap or a retry changes nothing, even after staff edited the order", async () => {
        await tap();
        await tap();
        expect(updates()).toHaveLength(1);
        row = { ...row, price: 56000, version: row.version + 1 };
        expect(await tap()).toEqual({ confirmed: false, outcome: null });
        expect(row.price).toBe(56000);
        expect(updates()).toHaveLength(1);
        expect(history()).toHaveLength(1);
    });

    it("two taps at the same moment discount once", async () => {
        await Promise.all([tap(), tap()]);
        expect(row).toMatchObject({ status: "confirmed", price: 36000, discount_amount: 4000 });
        expect(row.attention_reasons).toBeNull();
    });

    it("re-reads when staff saved a new price in between, and flags instead", async () => {
        raceOnce = () => { row = { ...row, price: 38000, discount_amount: 2000, version: row.version + 1 }; };
        expect(await tap()).toEqual({ confirmed: true, outcome: "flag" });
        expect(row).toMatchObject({ status: "confirmed", price: 38000, discount_amount: 2000, attention_reasons: [OFFER_CHECK] });
    });

    it("never reprices an order that already shipped: it is flagged once", async () => {
        row = order({ status: "in_transit", attention_reasons: ["address_incomplete"] });
        expect(await tap()).toEqual({ confirmed: false, outcome: "flag" });
        expect(row).toMatchObject({ status: "in_transit", price: 40000, attention_reasons: ["address_incomplete", OFFER_CHECK] });
        expect(await tap()).toEqual({ confirmed: false, outcome: null });
        expect(updates()).toHaveLength(1);
    });

    it("leaves a cancelled order alone", async () => {
        row = order({ status: "cancelled" });
        expect(await tap()).toEqual({ confirmed: false, outcome: null });
        expect(updates()).toHaveLength(0);
    });

    it("throws when the order cannot be saved, so Interakt sends the tap again", async () => {
        respond((q) => (q.target === "orders" ? { data: null, error: { message: "timeout" } } : { data: [], error: null }));
        await expect(tap()).rejects.toThrow("timeout");
    });
});
