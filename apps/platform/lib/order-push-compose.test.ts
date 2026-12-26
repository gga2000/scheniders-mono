import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compose, needsOrder } from "../../../supabase/functions/_shared/push-compose";

/*
 * What a computer pop-up says (send-order-push, concept B, 7 Dec 2026). The
 * audit found raw status codes («confirmed → in_transit»), emojis, formal
 * Arabic, the old shop name and a «تأكيد» button that confirmed nothing. Only
 * types that ring reach this function now (public.push_rings).
 */

const ORDER = {
    order_id: "4261207011",
    customer_name: "علي حسن",
    city: "الكرادة",
    price: 29000,
    delivery_fee: 5000,
    items: [{ name: "Envoy", quantity: 2 }, { name: "Fusion", quantity: 1 }],
};
const UUID = "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d";
const EMOJI = /\p{Extended_Pictographic}/u;
const STATUS_CODE = /in_transit|return_pending|no_response|pending_checkout|→/;

const RINGING_TYPES = [
    "order.created", "order.status_changed", "order.bulk_status_changed", "order.sla_breached", "order.customer_reply",
    "inventory.out_of_stock", "inventory.low_stock", "inventory.bulk_low", "inventory.ad_low_stock",
    "delivery.export_failed", "finance.wallet_empty", "finance.wallet_low",
    "wallet.auto_refill_failed", "whatsapp.custom_rejected",
    "prime.returning", "prime.cancelled", "prime.price_changed", "prime.partial", "prime.ticket_reply",
    "chat.mention", "support.reply", "team.member_joined", "team.role_changed", "digest", "product.photos_ready",
];

describe("order push wording", () => {
    it("a new order reads like the phone card: amount, customer, place, product", () => {
        const n = { type: "order.created", entity_type: "order", entity_id: UUID, entity_label: "#4261207011", payload: { new_status: "new" } };
        expect(needsOrder(n)).toBe(true);
        expect(compose(n, "ar", ORDER)).toEqual({
            title: "طلب جديد · 34,000 د.ع",
            body: "علي حسن · الكرادة\nEnvoy ×2 و1 غيره",
            url: `/orders?order=${UUID}`,
            actions: [{ action: "open", title: "افتح" }],
        });
    });

    it("shows what the customer pays: delivery on top, and nothing for a refund", () => {
        const title = (over: { price?: number | null; delivery_fee?: number | null }) =>
            compose({ type: "order.created", entity_type: "order", entity_id: UUID }, "ar", { ...ORDER, ...over }).title;
        expect(title({})).toBe("طلب جديد · 34,000 د.ع");
        expect(title({ delivery_fee: null })).toBe("طلب جديد · 29,000 د.ع");
        // A free replacement: the driver still takes the delivery.
        expect(title({ price: 0 })).toBe("طلب جديد · 5,000 د.ع");
        expect(title({ price: 0, delivery_fee: 0 })).toBe("طلب جديد");
        expect(title({ price: -3000 })).toBe("طلب جديد");
    });

    // The field is optional, so a sender that forgets to ask for it would quietly show the smaller number again.
    it.each(["send-order-push", "send-app-alert"])("%s asks for the delivery with the price", (sender) => {
        const source = readFileSync(join(__dirname, "../../../supabase/functions", sender, "index.ts"), "utf8");
        expect(source).toMatch(/\.select\("order_id, [^"]*\bprice, delivery_fee\b/);
        expect(source).toMatch(/\bdelivery_fee: z\./);
    });

    it("an ad that runs while its product ends says how much is left, and opens the ads page", () => {
        const n = { type: "inventory.ad_low_stock", entity_type: "product", entity_id: UUID, entity_label: "Fusion" };
        expect(compose({ ...n, payload: { stock: 6, days: 2 } }, "ar", null)).toMatchObject({
            title: "إعلان Fusion شغّال وبضاعته تخلص",
            body: "باقي 6 قطع، تخلص خلال يومين تقريباً",
            url: "/ads",
        });
        expect(compose({ ...n, payload: { stock: 1, days: 0 } }, "en", null).body).toBe("1 piece left. Gone today");
        expect(compose({ ...n, payload: { stock: 0, days: 0, closed: false } }, "ar", null))
            .toMatchObject({ title: "إعلان Fusion شغّال وما باقي منه شي", body: "المتجر بعده ياخذ طلبات عليه", url: "/ads" });
        expect(compose({ ...n, payload: { stock: 0, days: 0, closed: true } }, "ar", null))
            .toMatchObject({ title: "إعلان Fusion شغّال والمتجر يعرضه خلصان", body: "كل دينار يصرفه هسه رايح بلاش" });
        // By the kilo: the count is of quarter kilos, so only the days are said.
        expect(compose({ ...n, payload: { stock: 6, days: 2, unit: "kg" } }, "ar", null).body).toBe("تخلص خلال يومين تقريباً");
    });

    it("a new order whose row could not be read still says what it is", () => {
        const n = { type: "order.created", entity_type: "order", entity_id: UUID, entity_label: "#4261207011" };
        expect(compose(n, "ar", null)).toMatchObject({ title: "طلب جديد", body: "الزبون" });
    });

    it("status pushes name what happened in words, never as status codes", () => {
        const base = { type: "order.status_changed", entity_type: "order", entity_id: UUID };
        expect(compose({ ...base, actor_name: "Automation", payload: { old_status: "contacted", new_status: "cancelled" } }, "ar", ORDER).title)
            .toBe("علي حسن لغى على الواتساب");
        expect(compose({ ...base, actor_name: "noor", payload: { old_status: "in_transit", new_status: "rejected" } }, "ar", ORDER).title)
            .toBe("علي حسن رفض الطلب عند الباب");
        expect(compose({ ...base, actor_name: "noor", payload: { old_status: "in_transit", new_status: "return_pending" } }, "ar", ORDER))
            .toMatchObject({ title: "طلب علي حسن راجع للمحل", body: "34,000 د.ع · الكرادة · Envoy ×2 و1 غيره · noor" });
    });

    it("every status move is named in words, with the teammate who made it", () => {
        const base = { type: "order.status_changed", entity_type: "order", entity_id: UUID };
        const title = (actor: string, from: string, to: string) =>
            compose({ ...base, actor_name: actor, payload: { old_status: from, new_status: to } }, "ar", ORDER).title;
        expect(title("Automation", "new", "contacted")).toBe("اندزت رسالة التأكيد لـ علي حسن");
        expect(title("Automation", "contacted", "confirmed")).toBe("علي حسن أكّد على الواتساب");
        expect(title("karrar", "new", "confirmed")).toBe("تأكّد طلب علي حسن");
        expect(title("Automation", "contacted", "no_response")).toBe("علي حسن ما رد");
        expect(title("Mohammed", "confirmed", "cancelled")).toBe("انلغى طلب علي حسن");
        expect(title("noor", "confirmed", "in_transit")).toBe("طلب علي حسن صار عند المندوب");
        expect(title("Automation", "in_transit", "delivered")).toBe("وصل طلب علي حسن");
        const byNoor = compose({ ...base, actor_name: "noor", payload: { old_status: "confirmed", new_status: "in_transit" } }, "ar", ORDER);
        expect(byNoor.body).toBe("34,000 د.ع · الكرادة · Envoy ×2 و1 غيره · noor");
        const byBot = compose({ ...base, actor_name: "Automation", payload: { old_status: "in_transit", new_status: "delivered" } }, "ar", ORDER);
        expect(byBot.body).not.toContain("Automation");
    });

    it("a bulk move is one pop-up with the count and the status in words", () => {
        expect(compose({ type: "order.bulk_status_changed", payload: { count: 12, new_status: "in_transit" } }, "ar"))
            .toMatchObject({ title: "تحديث عدة طلبات", body: "12 طلب صار عند المندوب" });
    });

    it("every ringing type, in both languages: no emoji, no status code, the Fermi name, only open buttons", () => {
        for (const locale of ["ar", "en"] as const) {
            for (const type of RINGING_TYPES) {
                const shown = compose({
                    type, entity_type: "order", entity_id: UUID, entity_label: "#4261207011", actor_name: "noor",
                    payload: { old_status: "contacted", new_status: "cancelled", count: 3, hours: 2, stock: 1, balance: 2500, customer: "زينب", new_role: "employee" },
                }, locale, ORDER);
                const text = `${shown.title} ${shown.body}`;
                expect(text, `${locale} ${type}`).not.toMatch(EMOJI);
                expect(text, `${locale} ${type}`).not.toMatch(STATUS_CODE);
                expect(text, `${locale} ${type}`).not.toMatch(/شنايدر|Schenider|Scheniders/i);
                expect(shown.title.length, `${locale} ${type}`).toBeGreaterThan(0);
                for (const action of shown.actions) expect(action.action).toBe("open");
            }
        }
    });

    it("Prime problems open the order they are about", () => {
        const shown = compose({ type: "prime.cancelled", entity_type: "order", entity_id: UUID, entity_label: "#4261206002", payload: { customer: "يونس" } });
        expect(shown).toMatchObject({ title: "Prime لغت طرد", body: "طرد يونس · شوف شنو صار", url: `/orders?order=${UUID}` });
    });
    it("a failed delivery and a late customer reply say what to do", () => {
        const order = { entity_type: "order", entity_id: UUID, entity_label: "#4261206002" };
        expect(compose({ ...order, type: "prime.returning", payload: { customer: "يونس", attempt_failed: true } }))
            .toMatchObject({ title: "ما انسلم الطرد", body: "ما كدر المندوب يسلّم طرد يونس · اتصل بالزبون" });
        expect(compose({ ...order, type: "order.customer_reply", payload: { customer: "يونس", reason: "reply_wants_cancel" } }))
            .toMatchObject({ title: "الزبون رد بالواتساب", body: "يونس يريد يلغي بعد ما تأكد طلبه · اتصل بيه", url: `/orders?order=${UUID}` });
    });
});
