import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2, type SectionInstance, type StoreConfigV2 } from "@scheniders/shared";
import { runHealthChecks } from "@scheniders/shared/health-rules";
import { CHECK_COPY, CHECK_PASSED_COPY, checkCopyFixLabel, checkCopyMessage } from "@/lib/health-check-copy";

describe("health check copy", () => {
    it("every check with failure copy also says what it confirms when it passes", () => {
        const missing = Object.keys(CHECK_COPY).filter((id) => !CHECK_PASSED_COPY[id]?.ar);
        expect(missing).toEqual([]);
    });

    it("every check the engine runs has both copies", () => {
        const ids = runHealthChecks(emptyStoreConfigV2()).checks.map((c) => c.id);
        const missing = ids.filter((id) => !CHECK_COPY[id] || !CHECK_PASSED_COPY[id]);
        expect(missing).toEqual([]);
    });
});

describe("health check copy — a policy page with no section", () => {
    const POLICY_CHECKS = [
        "privacy_policy_has_content",
        "shipping_policy_has_content",
        "returns_policy_has_content",
        "terms_has_content",
    ];

    it("asks for the «Policy content» section the picker lists, not for a review", () => {
        // Every policy page of the empty config has no sections.
        const checks = runHealthChecks(emptyStoreConfigV2()).checks.filter((c) => POLICY_CHECKS.includes(c.id));
        expect(checks).toHaveLength(4);
        for (const check of checks) {
            expect(check.status).toBe("warn");
            expect(check.fix_action?.go_to).toMatchObject({ kind: "page", open: "add_section" });
            const say = (locale: "ar" | "en" | "ku") => ({
                message: checkCopyMessage(check.id, check.message, locale, check.status, check.reason),
                fix: checkCopyFixLabel(check.id, check.fix_action?.label, locale, check.status, check.reason),
            });
            expect(say("ar").message, check.id).toContain("ما بيها قسم «محتوى السياسة»");
            expect(say("ar").fix, check.id).toBe("ضيف قسم السياسة");
            expect(say("en").message, check.id).toContain("has no «Policy content» section");
            expect(say("en").fix, check.id).toBe("Add policy section");
            expect(say("ku").message, check.id).toContain("«Policy content»");
            expect(say("ku").fix, check.id).toBe("بەشی سیاسەت زیاد بکە");
        }
    });

    it("keeps the review words for a policy section nobody read yet", () => {
        const cfg = emptyStoreConfigV2();
        const page = cfg.pages.find((p) => p.page_id === "policy_shipping");
        if (!page) throw new Error("no shipping policy page in the empty config");
        page.sections = [{ id: "p1", type: "policy_content", enabled: true, base: { heading_i18n: {}, body_md_i18n: {} } }];
        const check = runHealthChecks(cfg).checks.find((c) => c.id === "shipping_policy_has_content");
        if (!check) throw new Error("no shipping policy check");
        expect(check.status).toBe("warn");
        expect(checkCopyMessage(check.id, check.message, "ar", check.status, check.reason)).toBe(
            "سياسة التوصيل مكتوبة من إعدادات متجرك، وبعدك ما قريتها.",
        );
        expect(checkCopyFixLabel(check.id, check.fix_action?.label, "ar", check.status, check.reason)).toBe("راجع سياسة التوصيل");
    });
});

describe("health check copy — the product page says when an order arrives", () => {
    type Check = ReturnType<typeof runHealthChecks>["checks"][number];

    /** The check for a product page holding `sections`, with `commerce` as
     *  the shop's settings. With none, the page shows the store's own photos
     *  and buy box (withDefaultSections). */
    function deliveryCheck(commerce: StoreConfigV2["commerce"], sections: SectionInstance[] = []): Check {
        const cfg = emptyStoreConfigV2();
        cfg.commerce = commerce;
        const product = cfg.pages.find((p) => p.page_id === "product");
        if (!product) throw new Error("no product page in the empty config");
        product.sections = sections;
        const check = runHealthChecks(cfg).checks.find((c) => c.id === "pdp_has_delivery_promise");
        if (!check) throw new Error("no delivery time check");
        return check;
    }
    const say = (check: Check, locale: "ar" | "en" | "ku") => ({
        message: checkCopyMessage(check.id, check.message, locale, check.status, check.reason),
        fix: checkCopyFixLabel(check.id, check.fix_action?.label, locale, check.status, check.reason),
    });

    it("with no time set, asks the merchant to set one, on Delivery fees", () => {
        const check = deliveryCheck({ shipping: { default_rate: { fee_iqd: 5000 } } });
        expect(check.fix_action?.go_to).toEqual({ kind: "settings", key: "shipping" });
        expect(say(check, "ar")).toEqual({
            message: "صفحات المنتج ما تبيّن إيمتى يوصل الطلب — أول سؤال قبل الشراء بالعراق.",
            fix: "حدد وقت التوصيل",
        });
        expect(say(check, "en").fix).toBe("Set a delivery time");
        expect(say(check, "ku").fix).toBe("کاتی گەیاندن دیاری بکە");
    });

    it("with a time set and no section that states it, asks for a section on the product page", () => {
        // The photos alone say nothing of delivery. (A page left empty shows
        // the buy box, whose card says the time: the check passes there.)
        const check = deliveryCheck({ delivery_promise: { baghdad_hours: 12, provinces_hours: 72 } }, [
            { id: "g1", type: "pdp_gallery", enabled: true, base: {} },
        ]);
        expect(check.fix_action?.go_to).toEqual({ kind: "page", page_id: "product", open: "add_section" });
        expect(say(check, "ar")).toEqual({ message: "صفحة المنتج ما بيها قسم يبيّن وقت التوصيل اللي حددته.", fix: "ضيف لصفحة المنتج" });
        expect(say(check, "en")).toEqual({
            message: "Your product page has no section that states the delivery time you set.",
            fix: "Add to Product page",
        });
        expect(say(check, "ku")).toEqual({
            message: "پەڕەی بەرهەم هیچ بەشێکی نییە کە ئەو کاتی گەیاندنەی دیاریت کردووە پیشان بدات.",
            fix: "بۆ پەڕەی بەرهەم زیادی بکە",
        });
    });
});

describe("health check copy — the contact page", () => {
    const say = (check: ReturnType<typeof runHealthChecks>["checks"][number], locale: "ar" | "en" | "ku") => ({
        message: checkCopyMessage(check.id, check.message, locale, check.status, check.reason),
        fix: checkCopyFixLabel(check.id, check.fix_action?.label, locale, check.status, check.reason),
    });

    it("says shoppers cannot reach a shop that shows no number, in each language, and asks for the number", () => {
        const check = runHealthChecks(emptyStoreConfigV2(), { whatsapp: null, phone: null }).checks.find(
            (c) => c.id === "contact_page_populated",
        );
        if (!check) throw new Error("no contact page check");
        expect(say(check, "ar")).toEqual({
            message: "ماكو رقم واتساب ولا موبايل يطلع بمتجرك، فالزبون ما يكدر يتواصل وياك من صفحة التواصل.",
            fix: "ضيف رقمك",
        });
        expect(say(check, "en")).toEqual({
            message: "No WhatsApp or phone number shows on your store, so shoppers can't reach you from your contact page.",
            fix: "Add your number",
        });
        expect(say(check, "ku").fix).toBe("ژمارەکەت زیاد بکە");
        expect(say(check, "ku").message).toContain("واتساپ");
    });

    it("calls the page empty only when every section on it is hidden", () => {
        const cfg = emptyStoreConfigV2();
        const page = cfg.pages.find((p) => p.page_id === "contact");
        if (!page) throw new Error("no contact page in the empty config");
        page.sections = [{ id: "c1", type: "faq_contact_split", enabled: false, base: {} }];
        const check = runHealthChecks(cfg, { whatsapp: "07801234567", phone: null }).checks.find(
            (c) => c.id === "contact_page_populated",
        );
        if (!check) throw new Error("no contact page check");
        expect(say(check, "ar")).toEqual({
            message: "كل أقسام صفحة التواصل مخفية، فالزبون يشوف صفحة فاضية.",
            fix: "عدّل صفحة التواصل",
        });
        expect(say(check, "en").message).toBe("Every section on your contact page is hidden, so shoppers see an empty page.");
    });

    it("asks for a contact card when the store has a number and nothing on the page shows it", () => {
        const cfg = emptyStoreConfigV2();
        const page = cfg.pages.find((p) => p.page_id === "contact");
        if (!page) throw new Error("no contact page in the empty config");
        page.sections = [{ id: "t1", type: "trust_badge_row", enabled: true, base: { items: [] } }];
        const check = runHealthChecks(cfg, { whatsapp: "07801234567", phone: "07801234567" }).checks.find(
            (c) => c.id === "contact_page_populated",
        );
        if (!check) throw new Error("no contact page check");
        expect(say(check, "ar")).toEqual({
            message: "عندك رقم، بس ماكو شي بصفحة التواصل يطلّعه، فالزبون ما يكدر يتواصل وياك منها.",
            fix: "ضيف بطاقة تواصل",
        });
        expect(say(check, "en")).toEqual({
            message: "Your store has a number, but nothing on your contact page shows it, so shoppers can't reach you from there.",
            fix: "Add a contact card",
        });
        expect(say(check, "ku").fix).toBe("کارتی پەیوەندی زیاد بکە");
    });

    it("once it passes, says what it checked: shoppers can reach the shop from the page", () => {
        expect(CHECK_PASSED_COPY.contact_page_populated).toEqual({
            en: "Shoppers can reach you from your contact page.",
            ar: "الزبون يكدر يتواصل وياك من صفحة التواصل.",
            ku: "کڕیار دەتوانێت لە پەڕەی پەیوەندییەوە پەیوەندیت پێوە بکات.",
        });
    });
});

describe("health check copy — the footer phone", () => {
    it("sends a store whose footer shows no phone to the footer's layout, naming the layouts that show one", () => {
        // The default footer (Classic dark) has no phone line.
        const check = runHealthChecks(emptyStoreConfigV2(), { whatsapp: "07801234567", phone: "07801234567" }).checks.find(
            (c) => c.id === "contact_phone_set",
        );
        if (!check) throw new Error("no footer phone check");
        const say = (locale: "ar" | "en" | "ku") => ({
            message: checkCopyMessage(check.id, check.message, locale, check.status, check.reason),
            fix: checkCopyFixLabel(check.id, check.fix_action?.label, locale, check.status, check.reason),
        });
        expect(say("ar")).toEqual({
            message: "أسفل المتجر ما يطلّع رقم موبايلك — الزباين ومنصات الإعلانات يدوّرون عليه. تخطيط «لوحة فاتحة» و«بوتيك» يطلّعوه.",
            fix: "غيّر تخطيط أسفل المتجر",
        });
        expect(say("en").fix).toBe("Change footer layout");
        expect(say("en").message).toContain("«Light panel» and «Boutique»");
        expect(say("ku").fix).toBe("ڕووکاری خوارەوەی فرۆشگا بگۆڕە");
    });

    it("says a hidden footer is hidden, and asks to show it", () => {
        const cfg = emptyStoreConfigV2();
        cfg.globals.footer = { id: "ftr", type: "site_footer", enabled: false, base: { layout: "info_panel" } };
        const check = runHealthChecks(cfg, { whatsapp: "07801234567", phone: "07801234567" }).checks.find(
            (c) => c.id === "contact_phone_set",
        );
        if (!check) throw new Error("no footer phone check");
        const say = (locale: "ar" | "en" | "ku") => ({
            message: checkCopyMessage(check.id, check.message, locale, check.status, check.reason),
            fix: checkCopyFixLabel(check.id, check.fix_action?.label, locale, check.status, check.reason),
        });
        expect(say("ar")).toEqual({
            message: "أسفل المتجر مخفي، فرقم موبايلك ما يطلع — الزباين ومنصات الإعلانات يدوّرون عليه.",
            fix: "طلّع أسفل المتجر",
        });
        expect(say("en")).toEqual({
            message: "Your footer is hidden, so your phone number doesn't show — customers and ad platforms look for one.",
            fix: "Show footer",
        });
        expect(say("ku").fix).toBe("خوارەوەی فرۆشگا پیشان بدە");
    });
});
