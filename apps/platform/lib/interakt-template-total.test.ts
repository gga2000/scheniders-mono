import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Order } from "@/types/order";

/*
 * Every order message quotes what the courier will collect.
 *
 * Every source stores `price` net of the discount (lib/order-money), so the
 * amount is price + delivery_fee; discount_amount is only a record and is never
 * subtracted again. The staff alert quotes the
 * same total (audit OR-3: a reminder said 40,000 and the courier asked 45,000).
 */

vi.mock("@/lib/whatsapp-wallet", () => ({
    SHOP_WALLET_EMPTY: "Shop wallet cannot pay for WhatsApp",
    SHOP_TRIAL_CAP_REACHED: "Store used all free trial WhatsApp messages",
    SHOP_DAILY_CAP_REACHED: "Store reached today's WhatsApp limit",
    SHOP_DEMO_NOT_SENT: "Demo store, not sent",
    whatsappSendRefusal: vi.fn(async () => null),
    takeDailySendSlot: vi.fn(async () => true),
}));

vi.mock("@/lib/supabase-server", async () =>
    (await import("@/lib/testing/store-contact-service-client")).storeContactSupabaseServer);

vi.mock("@/lib/env", () => ({
    env: { INTERAKT_API_KEY: "test-key", VERCEL_PROJECT_PRODUCTION_URL: "schenidersapp.xyz", INTERAKT_SENDER_TENANT_IDS: "11111111-1111-4111-8111-111111111111" },
    providerBaseUrls: { INTERAKT_API_BASE_URL: "https://api.interakt.ai" },
}));

import { sendTemplateMessage, sendStaffAlertMessage } from "./interakt";

const fetchMock = vi.fn();

beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ result: true, id: "m1" }),
        text: async () => "",
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

function order(overrides: Record<string, unknown>): Order {
    return {
        id: "uuid-1",
        order_id: "4261021001",
        tenant_id: "11111111-1111-4111-8111-111111111111",
        customer_name: "علي حسن",
        phone: "07701234567",
        items: [{ name: "عطر", quantity: 1, price: 40000 }],
        price: 40000,
        city: "بغداد",
        address_details: "الكرادة",
        ...overrides,
    } as unknown as Order;
}

function sentBody(): { name: string; bodyValues: string[] } {
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string) as {
        template: { name: string; bodyValues: string[] };
    };
    return body.template;
}

/** The courier amount: {{7}} on cod_order_confirm_v3 and on the staff alert. */
function sentTotal(): string {
    const t = sentBody();
    return t.bodyValues[6];
}

describe("{{7}}: price (net) + delivery", () => {
    it("confirmation quotes the net price plus delivery, without taking the discount off again", async () => {
        await sendTemplateMessage(
            order({ source: "storefront", price: 36000, discount_amount: 4000, delivery_fee: 5000 }),
            "confirmation",
        );
        expect(sentTotal()).toBe("41,000 د.ع");
    });

    it("confirmation adds delivery when there is no discount", async () => {
        await sendTemplateMessage(
            order({ source: "storefront", price: 35000, discount_amount: 0, delivery_fee: 5000 }),
            "confirmation",
        );
        expect(sentTotal()).toBe("40,000 د.ع");
    });

    it("confirmation treats a missing fee as zero", async () => {
        await sendTemplateMessage(
            order({ source: "storefront", price: 35000, discount_amount: null, delivery_fee: null }),
            "confirmation",
        );
        expect(sentTotal()).toBe("35,000 د.ع");
    });

    it("the staff alert quotes the same amount", async () => {
        await sendStaffAlertMessage(
            order({ source: "storefront", price: 36000, discount_amount: 4000, delivery_fee: 5000 }),
            "07801234567",
        );
        expect(sentTotal()).toBe("IQD 41,000");
    });
});

describe("{{7}} on every other source: the same total", () => {
    it("a Lightfunnels order as the webhook creates it", async () => {
        await sendTemplateMessage(
            order({ source: "lightfunnels", price: 34750, discount_amount: 0, delivery_fee: 0 }),
            "confirmation",
        );
        expect(sentTotal()).toBe("34,750 د.ع");
    });

    it("a Lightfunnels order staff later gave a discount and a fee (price is already net)", async () => {
        await sendTemplateMessage(
            order({ source: "lightfunnels", price: 30000, discount_amount: 4750, delivery_fee: 5000 }),
            "confirmation",
        );
        expect(sentTotal()).toBe("35,000 د.ع");
    });

    it("the staff alert for that Lightfunnels order", async () => {
        await sendStaffAlertMessage(
            order({ source: "lightfunnels", price: 30000, discount_amount: 4750, delivery_fee: 5000 }),
            "07801234567",
        );
        expect(sentTotal()).toBe("IQD 35,000");
    });

    it("a manual WhatsApp-source order", async () => {
        await sendTemplateMessage(
            order({ source: "whatsapp", price: 25000, discount_amount: 2500, delivery_fee: 5000 }),
            "confirmation",
        );
        expect(sentTotal()).toBe("30,000 د.ع");
    });
});

describe("the reminder and the offer quote the confirmation's amount", () => {
    const withDelivery = { source: "storefront", price: 36000, discount_amount: 4000, delivery_fee: 5000 };

    it("the reminder", async () => {
        await sendTemplateMessage(order(withDelivery), "reminder");
        expect(sentBody().bodyValues[4]).toBe("41,000 د.ع");
    });

    it("the offer: the percent comes off the products, delivery stays on both amounts", async () => {
        const result = await sendTemplateMessage(order(withDelivery), "discount", undefined, 10);
        expect(sentBody().bodyValues.slice(4, 6)).toEqual(["41,000 د.ع", "37,400 د.ع"]);
        expect(result.offer).toEqual({ order_price: 36000, order_discount: 4000, delivery_fee: 5000, offered_price: 32400 });
    });

    it("the offer at a price staff typed", async () => {
        const result = await sendTemplateMessage(order(withDelivery), "discount", undefined, undefined, 30000);
        expect(sentBody().bodyValues[5]).toBe("35,000 د.ع");
        expect(result.offer).toMatchObject({ offered_price: 30000 });
    });

    it.each([
        ["a paid order", { payment_status: "paid" }],
        ["a gift its sender pays for", { is_gift: true, payer: "sender" }],
    ])("%s is not told an amount to pay", async (_name, values) => {
        await sendTemplateMessage(order({ ...withDelivery, ...values }), "confirmation");
        expect(sentTotal()).toBe("ما تدفع شي عند الاستلام");
        fetchMock.mockClear();
        await sendTemplateMessage(order({ ...withDelivery, ...values }), "reminder");
        expect(sentBody().bodyValues[4]).toBe("ما تدفع شي عند الاستلام");
    });
});

describe("a line sold by an amount", () => {
    it("reads as the amount, not as a count of steps (audit OR-17)", async () => {
        await sendTemplateMessage(order({ items: [{ name: "لوز", quantity: 3, price: 2000, unit: "kg", unit_step: 0.25 }, { name: "عطر", quantity: 2, price: 5000 }] }), "confirmation");
        expect(sentBody().bodyValues[3]).toBe("لوز 750 غم، عطر × 2");
    });
});
