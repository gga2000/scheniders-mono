import { describe, expect, it } from "vitest";
import type { DuplicateWindowAlert } from "@/lib/duplicate-window";
import type { Order } from "@/types/order";
import { phoneMarks, type PhoneMarkFacts, type PhoneMarkId } from "./phone-marks";
import { WHATSAPP_NOTE_REST } from "./whatsapp-unsent";

const NOW = Date.parse("2026-12-25T09:00:00.000Z");
const PLAIN = {
    id: "o1",
    order_id: "4261225040",
    customer_name: "مريم صالح",
    phone: "07775110006",
    status: "new",
    created_at: "2026-12-25T08:00:00.000Z",
    items: [{ name: "عود ملكي", price: 40_000, quantity: 1 }],
    price: 40_000,
    delivery_fee: 5_000,
} as unknown as Order;
const NOTHING: PhoneMarkFacts = { blockedFor: null, customerOrders: 1, hasDuplicates: false, shopChargesDelivery: true };

const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key}(${Object.values(vars).join(",")})` : key);
const marksOf = (order: Partial<Order> = {}, facts: Partial<PhoneMarkFacts> = {}) =>
    phoneMarks({ ...PLAIN, ...order }, { ...NOTHING, ...facts }, { t, language: "ar", now: NOW });
const idsOf = (...args: Parameters<typeof marksOf>): PhoneMarkId[] => marksOf(...args).map(({ id }) => id);
const only = (id: PhoneMarkId, ...args: Parameters<typeof marksOf>) => marksOf(...args).find((mark) => mark.id === id);
const flagged = (...attention_reasons: string[]): Partial<Order> => ({ needs_attention: true, attention_reasons });
const twin = (severity: DuplicateWindowAlert["severity"]) => ({ severity }) as DuplicateWindowAlert;
const risk = (level: string, totalOrders = 0, deliveredCount = 0) => ({ risk_data: { level, historicalData: { totalOrders, deliveredCount } } }) as unknown as Partial<Order>;

describe("what is special about an order", () => {
    it("an ordinary order has nothing", () => {
        expect(marksOf()).toEqual([]);
        expect(marksOf(risk("low", 4, 4))).toEqual([]);
    });

    it("what the customer pressed on WhatsApp comes first, and only while it is still open", () => {
        const pressed = flagged("reply_wants_cancel");
        expect(idsOf({ ...pressed, status: "in_transit", priority: "urgent", is_gift: true })).toEqual(["reply", "urgent", "gift"]);
        expect(only("reply", { ...pressed, status: "in_transit" })).toMatchObject({ tone: "danger", detail: "orders.card.attn.reply_wants_cancel.tip" });
        expect(idsOf({ ...pressed, status: "cancelled" })).toEqual([]);
    });

    it("a customer the shop blocked is said before everything else, with the shop's own reason", () => {
        const [first, ...rest] = marksOf({ priority: "urgent", ...risk("high", 3, 0) }, { blockedFor: "رفض متكرر" });
        expect(first).toEqual({ id: "risk", tone: "danger", text: "phone.orders.risk.blocked", detail: "رفض متكرر" });
        expect(rest.map(({ id }) => id)).toEqual(["urgent"]);
        // Blocked without a reason: what they received so far says it.
        expect(only("risk", risk("low", 3, 0), { blockedFor: "" })?.detail).toBe("phone.order.received(3,0)");
    });

    it("a risky customer is said with what they received", () => {
        expect(only("risk", risk("high", 5, 2))).toMatchObject({ tone: "danger", text: "phone.orders.risk.high", detail: "phone.order.received(5,2)" });
        expect(only("risk", risk("medium"))).toEqual({ id: "risk", tone: "warn", text: "phone.orders.risk.medium", detail: undefined });
    });

    it("what the store warned about at checkout is not said twice, nor once the parcel left", () => {
        const reasons = flagged("high_risk_customer", "duplicate_order", "address_incomplete");
        expect(idsOf(reasons)).toEqual(["store", "store", "store"]);
        expect(idsOf({ ...reasons, ...risk("high") }, { duplicateAlert: twin("warning") })).toEqual(["risk", "duplicate", "store"]);
        expect(idsOf({ ...reasons, status: "in_transit" })).toEqual([]);
    });

    it("a twin order with money at risk is a danger; an old customer who ordered again is not a twin", () => {
        expect(only("duplicate", {}, { duplicateAlert: twin("critical") })?.tone).toBe("danger");
        expect(only("duplicate", {}, { duplicateAlert: twin("warning"), customerOrders: 4 })?.tone).toBe("warn");
        expect(idsOf({}, { hasDuplicates: true, customerOrders: 1 })).toEqual(["duplicate"]);
        expect(idsOf({}, { hasDuplicates: true, customerOrders: 4 })).toEqual(["customer"]);
    });

    it("what the courier did comes with the note it left", () => {
        expect(only("delivery", { ...flagged("delivery_amount_mismatch"), status: "delivered", delivery_note: " برايم سجّل 80,000 " })).toMatchObject({
            text: "orders.card.attn.delivery_amount_mismatch",
            detail: "برايم سجّل 80,000",
        });
    });

    it("a WhatsApp that did not go out says why in a sentence, without the codes, while the order still waits for the customer", () => {
        const unsent = { ...flagged("whatsapp_shop_wallet_empty"), delivery_note: `ما اندزت رسالة واتساب: رصيد محفظة المتجر ما يكفي${WHATSAPP_NOTE_REST}07775110006 (رمز الخطأ 400)` };
        expect(only("unsent", unsent)).toMatchObject({ text: "orders.card.attn.whatsapp_shop_wallet_empty", detail: "ما اندزت رسالة واتساب: رصيد محفظة المتجر ما يكفي" });
        expect(idsOf({ ...unsent, status: "in_transit" })).toEqual([]);
        // Its note is not the courier's.
        expect(only("delivery", { ...unsent, attention_reasons: ["whatsapp_shop_wallet_empty", "delivery_returning"] })?.detail).toBeUndefined();
    });

    it("a number that cannot be rung says so instead of why its WhatsApp stayed", () => {
        expect(idsOf({ ...flagged("whatsapp_invalid_number"), phone: "123" })).toEqual(["number"]);
    });

    it("a customer who did not answer: first the reminder is due, then the discount, and neither once they confirmed", () => {
        const contacted = (hoursAgo: number, more: Partial<Order> = {}) => ({ status: "contacted", created_at: new Date(NOW - hoursAgo * 3_600_000).toISOString(), ...more }) as Partial<Order>;
        expect(idsOf(contacted(1))).toEqual([]);
        expect(only("followUp", contacted(7))?.text).toBe("phone.orders.followUp.reminder");
        expect(only("followUp", contacted(49))?.text).toBe("phone.orders.followUp.discount");
        expect(idsOf(contacted(49, { self_confirmed_at: new Date(NOW).toISOString() }))).toEqual(["selfConfirm"]);
        expect(idsOf({ created_at: contacted(49).created_at })).toEqual([]);
    });

    it("a delivery day is good to know while it is ahead, and asks for someone once it passed", () => {
        expect(only("scheduled", { scheduled_date: "2026-12-25" })).toMatchObject({ tone: "info", text: "orders.filter.dueToday" });
        expect(only("scheduled", { scheduled_date: "2026-12-28" })?.tone).toBe("info");
        expect(only("scheduled", { scheduled_date: "2026-12-20" })?.tone).toBe("warn");
        expect(idsOf({ scheduled_date: "2026-12-20", status: "completed" })).toEqual([]);
    });

    it("the kind of order it is comes last and quiet", () => {
        const marks = marksOf({ is_gift: true, is_test: true, is_replacement: true, delivery_fee: 0, items: [{ name: "عود", price: 1, quantity: 1, is_open_box: true }] as Order["items"] }, { customerOrders: 3 });
        expect(marks.map(({ id }) => id)).toEqual(["replacement", "practice", "customer", "gift", "openBox", "freeDelivery"]);
        expect(marks.filter(({ id }) => id !== "practice").every(({ tone }) => tone === "calm")).toBe(true);
        // A missing fee can still be put right before the parcel leaves, not after.
        expect(idsOf({ delivery_fee: 0, status: "in_transit" })).toEqual([]);
        expect(idsOf({ delivery_fee: 0 }, { shopChargesDelivery: false })).toEqual([]);
    });

    it("an order in the trash or the archive, which only a search finds, says so first", () => {
        expect(idsOf({ deleted_at: "2026-12-20T00:00:00Z", priority: "urgent" })).toEqual(["trashed", "urgent"]);
        expect(idsOf({ is_archived: true })).toEqual(["archived"]);
    });
});
