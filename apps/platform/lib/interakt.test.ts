import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Order } from "@/types/order";

/*
 * Regression test for the Interakt 400:
 *   "Body's variable value should not contain any tabs, newline or more than
 *    2 consecutive spaces"
 *
 * Customer-entered fields (notably the free-form address) can contain runs of
 * spaces / tabs / newlines. Those were passed straight into Interakt template
 * variables, so a single messy order broke its WhatsApp confirmation. Every
 * outgoing template variable must be whitespace-normalized.
 */

// Provide an API key so sendTemplateMessage proceeds to the fetch.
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

import { productText, sendTemplateMessage, shopperName, shopperText, storeContactFrom } from "./interakt";
import { whatsappSendRefusal } from "@/lib/whatsapp-wallet";
import { setTestCustomTemplate } from "@/lib/testing/store-contact-service-client";

const fetchMock = vi.fn();

beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ result: true, data: { message_id: "m1" } }),
        text: async () => JSON.stringify({ result: true, data: { message_id: "m1" } }),
    });
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

function makeOrder(overrides: Partial<Order> = {}): Order {
    return {
        id: "uuid-1",
        order_id: "7208",
        tenant_id: "11111111-1111-4111-8111-111111111111",
        customer_name: "عدنان علي",
        phone: "07702770786",
        items: [{ name: "انفوي", quantity: 1, price: 34750 }],
        price: 34750,
        city: "بغداد",
        // 3 consecutive spaces + a stray tab/newline — exactly the shape Interakt rejects
        address_details: "مدينة الحريه/بستان الجلبي   قرب\tص.اريان\nابرا",
        ...overrides,
    } as unknown as Order;
}

describe("Interakt template variable sanitization", () => {
    it("strips tabs/newlines and collapses 3+ spaces in every body variable", async () => {
        const res = await sendTemplateMessage(makeOrder(), "confirmation");

        expect(res.success).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
        const values: string[] = sentBody.template.bodyValues;

        expect(values.length).toBeGreaterThan(0);
        for (const v of values) {
            expect(v).not.toMatch(/[\t\n\r]/);
            expect(v).not.toMatch(/ {3,}/);
        }
        // The address variable is now single-spaced.
        expect(values.some((v) => v.includes("الجلبي قرب"))).toBe(true);
    });

    it("never sends an empty body variable", async () => {
        await sendTemplateMessage(
            makeOrder({ customer_name: "   " as unknown as string }),
            "confirmation",
        );
        const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
        const values: string[] = sentBody.template.bodyValues;
        for (const v of values) {
            expect(v.length).toBeGreaterThan(0);
        }
    });
});

describe("Interakt template header picture", () => {
    it.each([
        ["confirmation", "cod_order_confirm_v3", "ar", "order-confirm.png"],
        ["reminder", "order_reminder_v3", "en", "order-reminder.png"],
        ["discount", "order_discount_offer_v3", "ar", "order-discount.png"],
    ] as const)("sends %s as the approved copy with its picture", async (type, name, language, picture) => {
        await sendTemplateMessage(makeOrder(), type);
        const sent = JSON.parse(fetchMock.mock.calls[0][1].body as string);
        expect(sent.template.name).toBe(name);
        expect(sent.template.languageCode).toBe(language);
        expect(sent.template.headerValues).toEqual([`https://schenidersapp.xyz/whatsapp/${picture}`]);
    });
});

describe("shopperText: typed name/address cannot carry a link to the recipient", () => {
    it("removes links and bare domains, keeps Arabic text", () => {
        expect(shopperText("طلبك ملغى استرجع فلوسك https://evil.example/x", 60)).toBe("طلبك ملغى استرجع فلوسك");
        expect(shopperText("علي www.bad.io كرادة", 60)).toBe("علي كرادة");
        expect(shopperText("visit evil.example/refund now", 60)).toBe("visit now");
        expect(shopperText("بغداد - الكرادة قرب جامع ١٢", 160)).toBe("بغداد - الكرادة قرب جامع ١٢");
    });

    it("drops every spelling of a dot, so look-alike domains cannot form a link", () => {
        expect(shopperText("evil。com/x", 60)).not.toMatch(/[.。]/);
        expect(shopperText("ﻫ.com", 60)).not.toContain(".");
        expect(shopperText("bit . ly/abc", 60)).not.toContain(".");
        expect(shopperText("evil．com", 60)).not.toMatch(/[.．]/);
        expect(shopperText("محمد علي", 60)).toBe("محمد علي");
        expect(shopperText("O'Neil-Smith", 60)).toBe("O'Neil-Smith");
    });

    it("caps length", () => {
        const out = shopperText("أ".repeat(300), 60);
        expect(out.length).toBe(60);
        expect(out.endsWith("…")).toBe(true);
    });
});

describe("productText: a product line cannot carry a message of its own (D-02)", () => {
    it("drops links, however they are spelled", () => {
        for (const name of ["ربحت جائزة، ادخل https://evil.example/x", "evil.example", "evil。com", "bit . ly/abc", "evil．com/x", "x@evil.example"]) {
            expect(productText(name)).not.toMatch(/evil[.。．]|\/|@|\. ?ly/);
        }
    });

    it("drops a phone number, spaced or not", () => {
        expect(productText("اتصل 07701234567")).toBe("اتصل");
        expect(productText("call 0770 123 4567 now")).toBe("call now");
    });

    it("keeps real product names and sizes", () => {
        for (const name of ["Envoy Blue 100ml", "زيت 1.5 L", "عطر فيوجن (50 مل)", "قميص L، أسود", "Vitamin C 20%", "Head & Shoulders", "أ+ب"]) {
            expect(productText(name)).toBe(name.normalize("NFKC"));
        }
    });

    it("is never empty and never long", () => {
        expect(productText("https://evil.example")).toBe("منتج");
        expect(productText("أ".repeat(300)).length).toBeLessThanOrEqual(80);
    });

    it("cleans the product line of a sent template", async () => {
        await sendTemplateMessage(makeOrder({ items: [{ name: "جائزة https://evil.example/x", quantity: 2, price: 1 }] as Order["items"] }), "confirmation");
        const body = String(fetchMock.mock.calls[0][1].body);
        expect(body).toContain("جائزة × 2");
        expect(body).not.toContain("evil");
    });
});

describe("shopperName", () => {
    it("drops digits so a name cannot carry a phone number, in any script", () => {
        expect(shopperName("اتصل 07701234567 علي")).toBe("اتصل علي");
        expect(shopperName("Ali ٠٧٧٠١٢٣٤٥٦٧")).toBe("Ali");
        expect(shopperName("Ali ０７７０")).toBe("Ali");
    });

    it("keeps a normal name", () => {
        expect(shopperName("علي حسن")).toBe("علي حسن");
    });

    it("is empty for a stand-in, so the message says «زبوننا العزيز»", async () => {
        expect(shopperName("بدون اسم")).toBe("");
        await sendTemplateMessage(makeOrder({ customer_name: "بدون اسم" }), "confirmation");
        expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).template.bodyValues[0]).toBe("زبوننا العزيز");
    });
});

describe("v3 templates name the store and give its own WhatsApp", () => {
    function sentValues(): string[] {
        return JSON.parse(fetchMock.mock.calls[0][1].body as string).template.bodyValues;
    }

    it("confirmation: store name {{2}} and {{8}}, order number {{3}}, products {{4}}, amount {{7}}, store WhatsApp {{9}}", async () => {
        await sendTemplateMessage(makeOrder(), "confirmation");
        const v = sentValues();
        expect(v).toHaveLength(9);
        expect(v[1]).toBe("عطور الكرادة");
        expect(v[2]).toBe("7208");
        expect(v[3]).toContain("انفوي");
        expect(v[6]).toBe("34,750 د.ع");
        expect(v[7]).toBe("عطور الكرادة");
        expect(v[8]).toBe("07801234567");
    });

    it("reminder: store name {{2}} and {{6}}, store WhatsApp {{7}}", async () => {
        await sendTemplateMessage(makeOrder(), "reminder");
        const v = sentValues();
        expect(v).toHaveLength(7);
        expect(v[1]).toBe("عطور الكرادة");
        expect(v[5]).toBe("عطور الكرادة");
        expect(v[6]).toBe("07801234567");
    });

    it("discount: store name {{2}} and {{7}}, percent {{3}}, store WhatsApp {{8}}", async () => {
        await sendTemplateMessage(makeOrder(), "discount", undefined, 10);
        const v = sentValues();
        expect(v).toHaveLength(8);
        expect(v[1]).toBe("عطور الكرادة");
        expect(v[2]).toBe("10%");
        expect(v[6]).toBe("عطور الكرادة");
        expect(v[7]).toBe("07801234567");
    });
});

describe("storeContactFrom", () => {
    it("prefers the store's WhatsApp number from Settings", () => {
        expect(storeContactFrom({
            business_name: "عطور الكرادة",
            contact_phone: "07701111111",
            store_config: { contact: { whatsapp_number: "07801234567" } },
        })).toEqual({ name: "عطور الكرادة", whatsapp: "07801234567" });
    });

    it("gives the number the store's own buttons open, and never a placeholder left there", () => {
        const account = { business_name: "متجر", contact_phone: "07701111111", store_config: { contact: { whatsapp_number: "07801234567" } } };
        expect(storeContactFrom({ ...account, store_whatsapp: "0781 222 3344" })?.whatsapp).toBe("07812223344");
        expect(storeContactFrom({ ...account, store_whatsapp: "" })?.whatsapp).toBe("07801234567");
        expect(storeContactFrom({ ...account, store_whatsapp: "07700000000" })?.whatsapp).toBe("07801234567");
    });

    it("names the store as its live store does, not by its sign-up name", () => {
        expect(storeContactFrom({
            business_name: "lm",
            identity_name: "بيت الحقائب",
            contact_phone: "07701111111",
            store_config: null,
        })?.name).toBe("بيت الحقائب");
        expect(storeContactFrom({ business_name: "lm", identity_name: " ", contact_phone: "07701111111", store_config: null })?.name)
            .toBe("lm");
    });

    it("falls back to the account contact phone", () => {
        expect(storeContactFrom({ business_name: "متجر", contact_phone: "07701111111", store_config: null })?.whatsapp)
            .toBe("07701111111");
    });

    it("returns null with no number, so the store cannot send", () => {
        expect(storeContactFrom({ business_name: "متجر", contact_phone: null, store_config: { contact: { whatsapp_number: " " } } }))
            .toBeNull();
    });

    it("returns null with no name, and strips links from the name", () => {
        expect(storeContactFrom({ business_name: "", contact_phone: "07701111111", store_config: null })).toBeNull();
        expect(storeContactFrom({ business_name: "متجر https://evil.example", contact_phone: "07701111111", store_config: null })?.name)
            .toBe("متجر");
    });
});

describe("a shop's paid custom message", () => {
    afterEach(() => setTestCustomTemplate(null));

    it("goes out under the shop's template name, its fields filled in the order they appear", async () => {
        setTestCustomTemplate({
            template_name: "custom_confirmation_100095_2",
            body: "هلا {customer_name}، طلبك {order_number} من {store_name} وصلنا. المبلغ {total}. للاستفسار {store_name} على {store_whatsapp} وشكراً",
            category: "utility",
        });
        const res = await sendTemplateMessage(makeOrder({ delivery_fee: 5000, source: "storefront" } as Partial<Order>), "confirmation");

        expect(res.success).toBe(true);
        expect(res.templateName).toBe("custom_confirmation_100095_2");
        const sent = JSON.parse(fetchMock.mock.calls[0][1].body as string);
        expect(sent.template.name).toBe("custom_confirmation_100095_2");
        expect(sent.template.languageCode).toBe("ar");
        expect(sent.template.headerValues).toEqual(["https://schenidersapp.xyz/whatsapp/order-confirm.png"]);
        expect(sent.template.bodyValues).toEqual([
            "عدنان علي",
            "7208",
            "عطور الكرادة",
            "39,750 د.ع",
            "عطور الكرادة",
            "07801234567",
        ]);
    });

    it("is priced by the category Meta approved it under", async () => {
        setTestCustomTemplate({
            template_name: "custom_reminder_100095_1",
            body: "تذكير من {store_name} بطلبك هسه",
            category: "marketing",
        });
        vi.mocked(whatsappSendRefusal).mockClear();
        await sendTemplateMessage(makeOrder(), "reminder");
        expect(whatsappSendRefusal).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111", "marketing");
    });

    it("fills an offer's discount and price after discount", async () => {
        setTestCustomTemplate({
            template_name: "custom_discount_100095_1",
            body: "خصم {discount} من {store_name}: {total} صار {discounted_price} بس اليوم",
            category: "marketing",
        });
        await sendTemplateMessage(makeOrder(), "discount", undefined, 20);
        const sent = JSON.parse(fetchMock.mock.calls[0][1].body as string);
        expect(sent.template.bodyValues).toEqual(["20%", "عطور الكرادة", "34,750 د.ع", "27,800 د.ع"]);
    });

    it("sends Fermi's own message when the shop has none switched on", async () => {
        const res = await sendTemplateMessage(makeOrder(), "confirmation");
        expect(res.templateName).toBe("cod_order_confirm_v3");
        const sent = JSON.parse(fetchMock.mock.calls[0][1].body as string);
        expect(sent.template.name).toBe("cod_order_confirm_v3");
    });
});
