import { describe, expect, it } from "vitest";
import type { PromiseField } from "@scheniders/sections/helpers/promise-fields";
import { DELIVERY_TIME_LABEL } from "@scheniders/shared/service-promises";
import { resolveFieldHelp, resolveFieldLabel, resolvePromiseNote } from "./section-field-meta";

describe("resolveFieldHelp", () => {
    it("finds help for a translated field under its plain key", () => {
        // The form passes `badge_i18n`; lookups drop the suffix first.
        expect(resolveFieldHelp(undefined, "badge_i18n", "ar")).toContain("{pct}");
        expect(resolveFieldHelp(undefined, "badge_i18n", "en")).toContain("{pct}");
    });

    it("returns null for a field whose label says enough", () => {
        expect(resolveFieldHelp(undefined, "title_i18n", "en")).toBeNull();
    });
});

describe("resolveFieldLabel", () => {
    it("labels a translated field like its plain key", () => {
        expect(resolveFieldLabel(undefined, "badge_i18n", "ar")).toBe("الشارة");
    });

    it("names the delivery card's own times in the merchant's words", () => {
        expect(resolveFieldLabel("delivery_promise", "own_baghdad_hours", "ar")).toBe("وقت التوصيل لبغداد (بالساعات)");
        expect(resolveFieldLabel("delivery_promise", "own_provinces_hours", "en")).toBe(
            "Delivery time to the other governorates (hours)",
        );
    });
});

describe("resolvePromiseNote — a note about the store's delivery time says where it is set", () => {
    /** Every field whose note is about the delivery time the store states:
     *  what it holds, and the item it sits in. */
    const TIME_FIELDS: [string, PromiseField, unknown, Record<string, unknown> | undefined][] = [
        ["the delivery-time label", { kind: "label" }, DELIVERY_TIME_LABEL, undefined],
        ["a card left empty under it", { kind: "card_body", title: "title_i18n" }, {}, { title_i18n: DELIVERY_TIME_LABEL }],
        ["an answer left empty under a delivery-time question", { kind: "answer", question: "q_i18n" }, {}, { q_i18n: { ar: "كم تستغرق مدة التوصيل؟" } }],
        ["a shipping tab left empty", { kind: "topic_body", key: "key", topics: { shipping: "delivery" } }, {}, { key: "shipping" }],
        ["the card's own time left empty", { kind: "own_delivery_time" }, {}, undefined],
        ["the card's hours", { kind: "fallback_hours" }, 24, undefined],
    ];
    const WHERE = {
        ar: "«وقت التوصيل» بأجور التوصيل",
        en: "“Delivery time” in Delivery fees",
        ku: "«کاتی گەیاندن» لە کرێی گەیاندن",
    } as const;

    for (const [what, field, value, siblings] of TIME_FIELDS) {
        it(`${what}: names «وقت التوصيل» on «أجور التوصيل», in each language`, () => {
            for (const locale of ["ar", "en", "ku"] as const) {
                expect(resolvePromiseNote(field, value, siblings, locale), locale).toContain(WHERE[locale]);
            }
        });
    }
});

describe("resolvePromiseNote — an empty returns answer", () => {
    it("tells the merchant what a shopper with no number or email to reach the shop reads there", () => {
        // The store says how a problem is sorted out only to a shopper who
        // can message the shop (returnsLine); the note says so.
        const field: PromiseField = { kind: "answer", question: "q_i18n" };
        const siblings = { q_i18n: { ar: "هل أقدر أستبدل أو أرجع الطلب؟" } };
        expect(resolvePromiseNote(field, {}, siblings, "en")).toBe(
            "Left empty, it says your store's return window. With none set, it says how a problem with an order is sorted out, or, while shoppers have no number or email to reach you on, that they can change or cancel an order when you contact them to confirm it.",
        );
        expect(resolvePromiseNote(field, {}, siblings, "ar")).toBe(
            "إذا خلّيته فاضي تطلع بيه مدة الإرجاع المحددة لمتجرك. وإذا ماكو مدة، يطلع شلون تنحل أي مشكلة بالطلب، أو إذا ماكو رقم ولا إيميل يوصلك بيه الزبون، يطلع إنه يكدر يغيّر طلبه أو يلغيه لما تتواصل وياه حتى تأكد الطلب.",
        );
        expect(resolvePromiseNote(field, {}, siblings, "ku")).toContain("ئیمەیڵ");
    });
});
