import { describe, it, expect } from "vitest";
import { runHealthChecks, blockingChecks, healthBand } from "./health-rules";
import { emptyStoreConfigV2 } from "./types/store-config-v2-resolver";
import type {
    PageId,
    SectionInstance,
    StoreConfigV2,
} from "./types/store-config-v2";

/* ─────────────────────────────────────────────────────────────────── */
/* Fixtures                                                            */
/* ─────────────────────────────────────────────────────────────────── */

function s(type: string, base: Record<string, unknown> = {}): SectionInstance {
    return {
        id: `${type}-${Math.random().toString(36).slice(2, 8)}`,
        type,
        enabled: true,
        base,
    };
}

function setPage(cfg: StoreConfigV2, id: PageId, sections: SectionInstance[]): void {
    const p = cfg.pages.find((p) => p.page_id === id);
    if (p) p.sections = sections;
}

function freshEmpty(): StoreConfigV2 {
    // Deep-clone so we don't mutate the shared EMPTY_BRAND_KIT object.
    return JSON.parse(JSON.stringify(emptyStoreConfigV2())) as StoreConfigV2;
}

function fullyPopulatedConfig(): StoreConfigV2 {
    const cfg = freshEmpty();
    cfg.brand_kit.identity = {
        name: "Test Store",
        tagline: { en: "Beautiful things, fairly priced." },
        logo_url: "https://cdn/logo.png",
        favicon_url: "https://cdn/favicon.ico",
        og_image_url: "https://cdn/og.jpg",
    };
    // Policies
    setPage(cfg, "policy_privacy", [s("about_block", { body: "Privacy text" })]);
    setPage(cfg, "policy_shipping", [s("about_block", { body: "Shipping text" })]);
    setPage(cfg, "policy_returns", [s("about_block", { body: "Returns text" })]);
    setPage(cfg, "policy_terms", [s("about_block", { body: "Terms text" })]);
    // Home
    setPage(cfg, "home", [
        s("hero_image", { title: "Welcome", image_url: "https://cdn/hero.jpg" }),
        s("trust_strip", { pills: [{ label_i18n: { en: "Free shipping" } }] }),
        s("product_grid", { title: "Best sellers" }),
        s("testimonials_carousel", { items: [{ quote: "Great" }] }),
        s("newsletter_inline", { headline: "Join us" }),
    ]);
    // Product page
    setPage(cfg, "product", [s("delivery_promise", { headline: "Fast delivery", own_baghdad_hours: 24, own_provinces_hours: 72 })]);
    // Cart
    setPage(cfg, "cart", [s("promo_banner", { headline: "Free gift over 50K" })]);
    // Contact
    setPage(cfg, "contact", [s("about_block", { body: "Reach us" })]);
    // Meta
    const home = cfg.pages.find((p) => p.page_id === "home")!;
    home.meta = {
        title: { en: "Test Store — best in Iraq" },
        description: { en: "Shop the best curated picks for Iraq." },
    };
    // Globals
    cfg.globals.analytics_pixels = s("analytics_pixels", {
        meta_pixel_id: "1234567890",
    });
    // The store's WhatsApp, and a footer whose lockup shows a call number.
    cfg.commerce = { whatsapp_number: "+9647701234567" };
    cfg.globals.footer = s("site_footer", {
        layout: "info_panel",
        contact: { phone: "+9647701234567" },
        social_links: { instagram: "https://instagram.com/x" },
    });
    return cfg;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Tests                                                               */
/* ─────────────────────────────────────────────────────────────────── */

describe("runHealthChecks — empty config", () => {
    const empty = freshEmpty();
    const report = runHealthChecks(empty);

    it("evaluates 38 checks", () => {
        expect(report.checks).toHaveLength(38);
    });

    it("scores in the needs-work band", () => {
        // Its four policy pages are not blank: each shows the policy built
        // from the shop's settings, which nobody has read yet (a warning).
        expect(report.score).toBeLessThan(40);
        expect(healthBand(report)).toBe("needs_work");
    });

    it("has multiple blocks_publish entries", () => {
        const blocked = blockingChecks(report);
        expect(blocked.length).toBeGreaterThan(1);
    });

    it("orders failing checks first", () => {
        const idx = report.checks.findIndex((c) => c.status === "pass");
        const failCount = report.checks.filter((c) => c.status === "fail").length;
        if (failCount > 0) {
            expect(idx === -1 || idx >= failCount).toBe(true);
        }
    });
});

describe("runHealthChecks — fully populated config", () => {
    const cfg = fullyPopulatedConfig();
    const report = runHealthChecks(cfg);

    it("scores above 80", () => {
        expect(report.score).toBeGreaterThan(80);
    });

    it("ad_compliance category reaches 100 once policies + pixels + og are set", () => {
        expect(report.category_scores.ad_compliance).toBe(100);
    });

    it("has no blocks_publish entries", () => {
        expect(blockingChecks(report)).toHaveLength(0);
    });
});

describe("whatsapp_number_set — config-level number is the source of truth", () => {
    it("passes on commerce.whatsapp_number alone (no section number)", () => {
        const cfg = freshEmpty();
        cfg.commerce = { whatsapp_number: "07701234567" };
        const report = runHealthChecks(cfg);
        const check = report.checks.find((c) => c.id === "whatsapp_number_set");
        expect(check?.status).toBe("pass");
    });

    it("still passes via section-level fallback for legacy stores", () => {
        const cfg = freshEmpty();
        cfg.globals.footer = s("footer", { whatsapp_number: "+9647701234567" });
        const report = runHealthChecks(cfg);
        const check = report.checks.find((c) => c.id === "whatsapp_number_set");
        expect(check?.status).toBe("pass");
    });

    it("warns when neither config nor sections carry a number", () => {
        const cfg = freshEmpty();
        const report = runHealthChecks(cfg);
        const check = report.checks.find((c) => c.id === "whatsapp_number_set");
        expect(check?.status).toBe("warn");
    });

    it("a placeholder number is no number: no WhatsApp button opens it", () => {
        const cfg = freshEmpty();
        cfg.commerce = { whatsapp_number: "07700000000" };
        const status = (ctx?: Parameters<typeof runHealthChecks>[1]) =>
            runHealthChecks(cfg, ctx).checks.find((c) => c.id === "whatsapp_number_set")?.status;
        expect(status()).toBe("warn");
        // The number the storefront resolves (none here) is the one that counts.
        expect(status({ whatsapp: null, phone: null })).toBe("warn");
    });

    it("says the same as the contact page check about a store whose only numbers are placeholders", () => {
        // mtjr-tjryby-claude as read on 30 Nov 2026: every number field holds
        // 07700000000, so the storefront resolves none.
        const cfg = freshEmpty();
        cfg.commerce = { whatsapp_number: "07700000000" };
        const report = runHealthChecks(cfg, { whatsapp: null, phone: null });
        expect(report.checks.find((c) => c.id === "contact_page_populated")).toMatchObject({
            status: "warn",
            reason: "no_number",
        });
        expect(report.checks.find((c) => c.id === "whatsapp_number_set")?.status).toBe("warn");
    });

    it("a section's own number counts only when a shopper can reach it", () => {
        const status = (number: string) => {
            const cfg = freshEmpty();
            setPage(cfg, "contact", [s("faq_contact_split", { contact: { whatsapp_number: number } })]);
            return runHealthChecks(cfg).checks.find((c) => c.id === "whatsapp_number_set")?.status;
        };
        expect(status("0770000000")).toBe("warn");
        expect(status("07712345678")).toBe("pass");
    });
});

describe("runHealthChecks — adding policies pushes ad_compliance to 100", () => {
    it("starts low, ends at 100", () => {
        const cfg = freshEmpty();
        // Set the non-policy ad-compliance bits so the only missing pieces
        // are policy pages.
        cfg.brand_kit.identity.og_image_url = "https://cdn/og.jpg";
        cfg.globals.analytics_pixels = s("analytics_pixels", { meta_pixel_id: "1" });
        cfg.commerce = { whatsapp_number: "+9647701234567" };
        cfg.globals.footer = s("site_footer", { layout: "info_panel" });

        const before = runHealthChecks(cfg);
        expect(before.category_scores.ad_compliance).toBeLessThan(100);

        setPage(cfg, "policy_privacy", [s("about_block", { body: "x" })]);
        setPage(cfg, "policy_shipping", [s("about_block", { body: "x" })]);
        setPage(cfg, "policy_returns", [s("about_block", { body: "x" })]);
        setPage(cfg, "policy_terms", [s("about_block", { body: "x" })]);

        const after = runHealthChecks(cfg);
        expect(after.category_scores.ad_compliance).toBe(100);
    });
});

describe("runHealthChecks — a policy page counts once the merchant owns its text", () => {
    const SEEDED = {
        heading_i18n: { ar: "سياستنا", en: "Our policy" },
        body_md_i18n: {
            en: "## Overview\n\nWe deliver across Iraq with cash on delivery and a free inspection on arrival.\n\n## What's included\n\n- Free inspection on delivery\n- Same-day Baghdad shipping\n- **14-day returns** on unopened items\n- Cash on delivery across every governorate\n\n## How to contact us\n\nReach out on WhatsApp or via the contact page — we reply within one business day.",
        },
    };
    const shipping = (cfg: StoreConfigV2) =>
        runHealthChecks(cfg).checks.find((c) => c.id === "shipping_policy_has_content");

    it("warns while the page shows the policy written from settings, and opens that section", () => {
        for (const base of [{ heading_i18n: {}, body_md_i18n: {} }, SEEDED]) {
            const cfg = fullyPopulatedConfig();
            const policy = s("policy_content", base);
            setPage(cfg, "policy_shipping", [policy]);
            const check = shipping(cfg);
            expect(check?.status).toBe("warn");
            expect(check?.blocks_publish).toBeFalsy();
            expect(check?.fix_action?.go_to).toEqual({ kind: "section", page_id: "policy_shipping", section_id: policy.id });
            expect(check?.reason).toBeUndefined();
        }
    });

    it("passes once the merchant accepted it or wrote their own", () => {
        const accepted = fullyPopulatedConfig();
        setPage(accepted, "policy_shipping", [s("policy_content", { ...SEEDED, reviewed_at: "2026-11-29T10:00:00.000Z" })]);
        expect(shipping(accepted)?.status).toBe("pass");
        const own = fullyPopulatedConfig();
        setPage(own, "policy_shipping", [s("policy_content", { body_md_i18n: { ar: "نوصّل خلال يومين." } })]);
        expect(shipping(own)?.status).toBe("pass");
    });

    it("warns about a page with no sections like an unread policy: the store shows the built one", () => {
        const empty = fullyPopulatedConfig();
        setPage(empty, "policy_shipping", []);
        const missing = fullyPopulatedConfig();
        missing.pages = missing.pages.filter((p) => p.page_id !== "policy_shipping");
        for (const cfg of [empty, missing]) {
            const check = shipping(cfg);
            expect(check?.status).toBe("warn");
            expect(check?.blocks_publish).toBeFalsy();
            // The merchant reviews a policy in its section, so the fix lands
            // on the page with the section picker open, and the copy asks
            // for that section (reason) instead of a review.
            expect(check?.fix_action?.go_to).toEqual({ kind: "page", page_id: "policy_shipping", open: "add_section" });
            expect(check?.reason).toBe("no_section");
        }
    });

    it("fails when every section on the page is hidden: shoppers see nothing", () => {
        const cfg = fullyPopulatedConfig();
        setPage(cfg, "policy_shipping", [{ ...s("policy_content", { body_md_i18n: { ar: "نصّي" } }), enabled: false }]);
        expect(shipping(cfg)?.status).toBe("fail");
        expect(shipping(cfg)?.blocks_publish).toBe(true);
    });

    it("ignores a hidden unread section next to the merchant's own", () => {
        const cfg = fullyPopulatedConfig();
        setPage(cfg, "policy_shipping", [
            s("policy_content", { body_md_i18n: { ar: "نصّي" } }),
            { ...s("policy_content", SEEDED), enabled: false },
        ]);
        expect(shipping(cfg)?.status).toBe("pass");
    });
});

describe("runHealthChecks — home_has_content (EC11)", () => {
    it("blocks publish when the home page has zero sections", () => {
        const cfg = fullyPopulatedConfig();
        setPage(cfg, "home", []);
        const r = runHealthChecks(cfg);
        const home = r.checks.find((c) => c.id === "home_has_content");
        expect(home?.status).toBe("fail");
        expect(home?.blocks_publish).toBe(true);
    });

    it("blocks publish when every home section is disabled (all-hidden)", () => {
        const cfg = fullyPopulatedConfig();
        const homePage = cfg.pages.find((p) => p.page_id === "home")!;
        homePage.sections = homePage.sections.map((s) => ({ ...s, enabled: false }));
        const r = runHealthChecks(cfg);
        const home = r.checks.find((c) => c.id === "home_has_content");
        expect(home?.status).toBe("fail");
        expect(home?.blocks_publish).toBe(true);
    });

    it("passes when the home page has at least one visible section", () => {
        const cfg = fullyPopulatedConfig();
        const r = runHealthChecks(cfg);
        const home = r.checks.find((c) => c.id === "home_has_content");
        expect(home?.status).toBe("pass");
    });
});

describe("runHealthChecks — lorem ipsum detector", () => {
    it("trips when 'lorem ipsum dolor' is found in section text", () => {
        const cfg = fullyPopulatedConfig();
        setPage(cfg, "home", [
            s("hero_image", {
                title: "Lorem ipsum dolor sit amet",
                image_url: "https://cdn/hero.jpg",
            }),
            ...(cfg.pages.find((p) => p.page_id === "home")?.sections ?? []),
        ]);
        const r = runHealthChecks(cfg);
        const lorem = r.checks.find((c) => c.id === "no_lorem_ipsum");
        expect(lorem?.status).toBe("fail");
    });

    it("passes when no placeholder text exists", () => {
        const cfg = fullyPopulatedConfig();
        const r = runHealthChecks(cfg);
        const lorem = r.checks.find((c) => c.id === "no_lorem_ipsum");
        expect(lorem?.status).toBe("pass");
    });
});

describe("runHealthChecks — hero image content rule", () => {
    it("warns when a hero has no image", () => {
        const cfg = fullyPopulatedConfig();
        setPage(cfg, "home", [s("hero_image", { title: "x" })]);
        const r = runHealthChecks(cfg);
        const c = r.checks.find((c) => c.id === "at_least_one_image_per_hero");
        expect(c?.status).toBe("warn");
    });
});

describe("runHealthChecks — translation completeness rule", () => {
    it("passes when only the default locale is enabled (no secondary to translate)", () => {
        const cfg = fullyPopulatedConfig(); // en-only, enabled=[en]
        const c = runHealthChecks(cfg).checks.find(
            (c) => c.id === "translations_complete",
        );
        expect(c?.status).toBe("pass");
    });

    it("warns (without blocking) when an enabled secondary locale is mostly untranslated", () => {
        const cfg = fullyPopulatedConfig();
        cfg.default_locale = "ar";
        cfg.enabled_locales = ["ar", "en"];
        // Home has Arabic i18n content but English is missing.
        setPage(cfg, "home", [
            s("hero_image", {
                title_i18n: { ar: "مرحبا بكم" },
                subtitle_i18n: { ar: "تسوّق الآن" },
                image_url: "https://cdn/hero.jpg",
            }),
        ]);
        const c = runHealthChecks(cfg).checks.find(
            (c) => c.id === "translations_complete",
        );
        expect(c?.status).toBe("warn");
        expect(c?.blocks_publish).not.toBe(true);
    });

    it("passes when every enabled locale is fully translated", () => {
        const cfg = fullyPopulatedConfig();
        cfg.default_locale = "ar";
        cfg.enabled_locales = ["ar", "en"];
        setPage(cfg, "home", [
            s("hero_image", {
                title_i18n: { ar: "مرحبا", en: "Welcome" },
                image_url: "https://cdn/hero.jpg",
            }),
        ]);
        const c = runHealthChecks(cfg).checks.find(
            (c) => c.id === "translations_complete",
        );
        expect(c?.status).toBe("pass");
    });
});

describe("runHealthChecks — score distribution example", () => {
    it("prints empty and full scores for the final report", () => {
        const empty = runHealthChecks(freshEmpty());
        const full = runHealthChecks(fullyPopulatedConfig());
        // Surface in test output for the agent to copy into the final
        // summary. The asserts below ensure the numbers are coherent.
        // eslint-disable-next-line no-console
        console.log(
            JSON.stringify(
                {
                    empty: { score: empty.score, categories: empty.category_scores },
                    full: { score: full.score, categories: full.category_scores },
                },
                null,
                2,
            ),
        );
        expect(empty.score).toBeLessThan(full.score);
    });
});

/* ─────────────────────────────────────────────────────────────────── */
/* New checks — H3 (noindex), H5 (alt text), H6 (dead links)            */
/* ─────────────────────────────────────────────────────────────────── */

function checkStatus(cfg: StoreConfigV2, id: string): string | undefined {
    return runHealthChecks(cfg).checks.find((c) => c.id === id)?.status;
}

describe("important_pages_indexable (H3)", () => {
    it("passes when nothing is noindexed", () => {
        expect(checkStatus(freshEmpty(), "important_pages_indexable")).toBe("pass");
    });
    it("fails when the home page is noindex", () => {
        const cfg = freshEmpty();
        const home = cfg.pages.find((p) => p.page_id === "home");
        if (home) home.meta = { noindex: true };
        expect(checkStatus(cfg, "important_pages_indexable")).toBe("fail");
    });
    it("warns when a policy page is noindex", () => {
        const cfg = freshEmpty();
        const pol = cfg.pages.find((p) => p.page_id === "policy_returns");
        if (pol) pol.meta = { noindex: true };
        expect(checkStatus(cfg, "important_pages_indexable")).toBe("warn");
    });
});

describe("images_have_alt_text (H5)", () => {
    it("warns when an image has an empty alt sibling", () => {
        const cfg = freshEmpty();
        setPage(cfg, "home", [
            s("hero_image", { image_url: "https://cdn/h.jpg", alt: "" }),
        ]);
        expect(checkStatus(cfg, "images_have_alt_text")).toBe("warn");
    });
    it("passes when alt is filled", () => {
        const cfg = freshEmpty();
        setPage(cfg, "home", [
            s("hero_image", { image_url: "https://cdn/h.jpg", alt: "A hero" }),
        ]);
        expect(checkStatus(cfg, "images_have_alt_text")).toBe("pass");
    });
    it("skips decorative images with no alt field at all", () => {
        const cfg = freshEmpty();
        setPage(cfg, "home", [
            s("logo_strip", { image_url: "https://cdn/logo.jpg" }),
        ]);
        expect(checkStatus(cfg, "images_have_alt_text")).toBe("pass");
    });
});

describe("no_dead_cta_links (H6)", () => {
    it("warns on a '#' CTA href", () => {
        const cfg = freshEmpty();
        setPage(cfg, "home", [s("cta_banner", { cta_href: "#" })]);
        expect(checkStatus(cfg, "no_dead_cta_links")).toBe("warn");
    });
    it("warns on a localhost link", () => {
        const cfg = freshEmpty();
        setPage(cfg, "home", [s("hero_image", { href: "http://localhost:3001/x" })]);
        expect(checkStatus(cfg, "no_dead_cta_links")).toBe("warn");
    });
    it("passes on a real href and ignores an empty optional url", () => {
        const cfg = freshEmpty();
        setPage(cfg, "home", [s("cta_banner", { cta_href: "/products", url: "" })]);
        expect(checkStatus(cfg, "no_dead_cta_links")).toBe("pass");
    });
    it("does not flag a localhost image_url (not a CTA field)", () => {
        const cfg = freshEmpty();
        setPage(cfg, "home", [
            s("hero_image", { image_url: "http://localhost/h.jpg" }),
        ]);
        expect(checkStatus(cfg, "no_dead_cta_links")).toBe("pass");
    });
});

describe("default_locale_enabled", () => {
    it("passes when the default locale is enabled", () => {
        const cfg = freshEmpty();
        cfg.default_locale = "ar";
        cfg.enabled_locales = ["ar", "en"];
        expect(checkStatus(cfg, "default_locale_enabled")).toBe("pass");
    });

    it("passes when no locales are explicitly enabled (all supported)", () => {
        const cfg = freshEmpty();
        cfg.default_locale = "ku";
        cfg.enabled_locales = [];
        expect(checkStatus(cfg, "default_locale_enabled")).toBe("pass");
    });

    it("warns when the default locale is not in the enabled list", () => {
        const cfg = freshEmpty();
        cfg.default_locale = "ku";
        cfg.enabled_locales = ["ar", "en"];
        expect(checkStatus(cfg, "default_locale_enabled")).toBe("warn");
    });
});

describe("runHealthChecks — checks match what the storefront shows", () => {
    it("product and category templates never count as missing a Google title", () => {
        const cfg = fullyPopulatedConfig();
        for (const p of cfg.pages) {
            p.meta = { ...(p.meta ?? {}), title: { en: "T" } };
        }
        for (const id of ["product", "category"] as PageId[]) {
            const page = cfg.pages.find((p) => p.page_id === id);
            if (page) page.meta = {};
        }
        const c = runHealthChecks(cfg).checks.find((c) => c.id === "every_page_has_meta_title");
        expect(c?.status).toBe("pass");
    });

    it("names the pages missing a title and opens the SEO tab", () => {
        const cfg = fullyPopulatedConfig();
        const about = cfg.pages.find((p) => p.page_id === "about");
        if (about) about.meta = {};
        const c = runHealthChecks(cfg).checks.find((c) => c.id === "every_page_has_meta_title");
        expect(c?.message).toContain("about");
        expect(c?.fix_action?.go_to).toMatchObject({ kind: "page", tab: "seo" });
    });

    it("an Arabic-only store (no enabled locales) is not asked for translations", () => {
        const cfg = fullyPopulatedConfig();
        cfg.default_locale = "ar";
        cfg.enabled_locales = [];
        setPage(cfg, "home", [s("hero_image", { title_i18n: { ar: "مرحبا" }, image_url: "x" })]);
        const c = runHealthChecks(cfg).checks.find((c) => c.id === "translations_complete");
        expect(c?.status).toBe("pass");
    });

    it("counts Arabic font pairings in the font budget", () => {
        const cfg = fullyPopulatedConfig();
        cfg.brand_kit.typography = {
            ...cfg.brand_kit.typography,
            display: "Inter",
            body: "Inter",
            display_ar: "Readex Pro",
            body_ar: "Cairo",
        };
        const c = runHealthChecks(cfg).checks.find((c) => c.id === "font_count_reasonable");
        expect(c?.status).toBe("warn");
    });

    it("pixel fix opens the pixels screen", () => {
        const cfg = freshEmpty();
        const c = runHealthChecks(cfg).checks.find((c) => c.id === "pixel_or_gtm_configured");
        expect(c?.fix_action?.go_to).toEqual({ kind: "settings", key: "pixels" });
    });

    it("a WhatsApp number the store shows from Settings passes", () => {
        const c = runHealthChecks(freshEmpty(), { whatsapp: "07779703832" }).checks.find(
            (c) => c.id === "whatsapp_number_set",
        );
        expect(c?.status).toBe("pass");
    });
});

describe("contact_page_populated — what shoppers see at /contact", () => {
    const contactCheck = (cfg: StoreConfigV2, ctx: Parameters<typeof runHealthChecks>[1]) =>
        runHealthChecks(cfg, ctx).checks.find((c) => c.id === "contact_page_populated");
    const NO_NUMBER = { whatsapp: null, phone: null };
    const STORE_NUMBER = { whatsapp: "07801234567", phone: "07801234567" };
    /** A contact card (faq_contact_split) with a question and a button. */
    const card = (contact: Record<string, unknown> = {}) =>
        s("faq_contact_split", {
            items: [{ q_i18n: { ar: "شلون أطلب؟" }, a_i18n: { ar: "من صفحة المنتج." } }],
            contact: { cta_label_i18n: { ar: "التواصل على واتساب" }, whatsapp_number: "", ...contact },
        });
    const trustRowOnly = (cfg: StoreConfigV2) =>
        setPage(cfg, "contact", [s("trust_badge_row", { items: [{ label_i18n: { ar: "الدفع عند الاستلام" } }] })]);

    it("passes an empty contact page, which shows the store's own card with the store's WhatsApp", () => {
        expect(contactCheck(freshEmpty(), STORE_NUMBER)?.status).toBe("pass");
    });

    it("warns that shoppers cannot reach the shop while it shows no number, and opens Settings → Business", () => {
        const empty = contactCheck(freshEmpty(), NO_NUMBER);
        const own = freshEmpty();
        setPage(own, "contact", [s("faq_contact_split", { title_i18n: { ar: "عندك سؤال؟" } })]);
        for (const check of [empty, contactCheck(own, NO_NUMBER)]) {
            expect(check?.status).toBe("warn");
            expect(check?.reason).toBe("no_number");
            expect(check?.fix_action?.go_to).toEqual({ kind: "external", href: "/settings?section=business" });
        }
    });

    it("counts the call number a footer lockup shows, as the footer phone check does", () => {
        const cfg = freshEmpty();
        trustRowOnly(cfg);
        cfg.globals.footer = s("site_footer", { layout: "info_panel", contact: { phone: "07801234567" } });
        const report = runHealthChecks(cfg, NO_NUMBER);
        expect(report.checks.find((c) => c.id === "contact_phone_set")?.status).toBe("pass");
        expect(report.checks.find((c) => c.id === "contact_page_populated")?.status).toBe("pass");
    });

    it("the default footer shows no number: a page without a contact card leaves the store's number unseen", () => {
        // The store has a WhatsApp and a call number; the contact page holds
        // only a trust row, and the footer is the default (bento) one.
        const cfg = freshEmpty();
        trustRowOnly(cfg);
        const check = contactCheck(cfg, STORE_NUMBER);
        expect(check?.status).toBe("warn");
        expect(check?.reason).toBe("no_section");
        expect(check?.fix_action?.go_to).toEqual({ kind: "page", page_id: "contact", open: "add_section" });
        // A footer stored with the bento layout, its own phone set, shows none either.
        cfg.globals.footer = s("site_footer", { layout: "bento", contact: { phone: "07801234567" } });
        expect(contactCheck(cfg, STORE_NUMBER)?.reason).toBe("no_section");
    });

    it("a placeholder the footer holds is no number", () => {
        const cfg = freshEmpty();
        cfg.globals.footer = s("site_footer", { layout: "info_panel", contact: { phone: "0770000000" } });
        expect(contactCheck(cfg, NO_NUMBER)).toMatchObject({ status: "warn", reason: "no_number" });
    });

    it("the contact card's own WhatsApp reaches shoppers when the store has none", () => {
        const cfg = freshEmpty();
        setPage(cfg, "contact", [card({ whatsapp_number: "07712345678" })]);
        cfg.globals.footer = s("site_footer", { layout: "info_panel" });
        const report = runHealthChecks(cfg, NO_NUMBER);
        expect(report.checks.find((c) => c.id === "whatsapp_number_set")?.status).toBe("pass");
        expect(report.checks.find((c) => c.id === "contact_page_populated")?.status).toBe("pass");
        // A placeholder on the card opens no chat: the card shows no button.
        setPage(cfg, "contact", [card({ whatsapp_number: "07700000000" })]);
        expect(contactCheck(cfg, NO_NUMBER)).toMatchObject({ status: "warn", reason: "no_number" });
    });

    it("a card shows its WhatsApp only with a question and a button label", () => {
        const cfg = freshEmpty();
        const noQuestions = card();
        noQuestions.base = { ...noQuestions.base, items: [] };
        const noLabel = card({ cta_label_i18n: { ar: "" } });
        for (const section of [noQuestions, noLabel, { ...card(), enabled: true, type: "trust_badge_row" }]) {
            setPage(cfg, "contact", [section]);
            expect(contactCheck(cfg, STORE_NUMBER)?.reason, section.type).toBe("no_section");
        }
        setPage(cfg, "contact", [card()]);
        expect(contactCheck(cfg, STORE_NUMBER)?.status).toBe("pass");
    });

    it("the WhatsApp the boutique footer and the overlay header's menu show counts on the contact page", () => {
        const boutique = freshEmpty();
        trustRowOnly(boutique);
        boutique.globals.footer = s("site_footer", { layout: "boutique" });
        expect(contactCheck(boutique, { whatsapp: "07801234567", phone: null })?.status).toBe("pass");

        const overlay = freshEmpty();
        trustRowOnly(overlay);
        overlay.globals.header = s("site_header", { layout: "floating_pill", surface: "overlay" });
        expect(contactCheck(overlay, STORE_NUMBER)?.status).toBe("pass");
        overlay.globals.header = s("site_header", { layout: "floating_pill", surface: "solid" });
        expect(contactCheck(overlay, STORE_NUMBER)?.reason).toBe("no_section");
    });

    it("warns about an empty page only when every section on it is hidden", () => {
        const cfg = freshEmpty();
        setPage(cfg, "contact", [{ ...s("faq_contact_split"), enabled: false }]);
        const check = contactCheck(cfg, { whatsapp: "07801234567", phone: "07801234567" });
        expect(check?.status).toBe("warn");
        expect(check?.reason).toBeUndefined();
        expect(check?.fix_action?.go_to).toEqual({ kind: "page", page_id: "contact" });
    });
});

describe("contact_phone_set — the call number the footer shows", () => {
    const phoneCheck = (cfg: StoreConfigV2, ctx: Parameters<typeof runHealthChecks>[1]) =>
        runHealthChecks(cfg, ctx).checks.find((c) => c.id === "contact_phone_set");
    const STORE_NUMBER = { whatsapp: "07801234567", phone: "07801234567" };
    const NO_NUMBER = { whatsapp: null, phone: null };

    it("passes when a lockup that shows a call number has one: the footer's own, else the store's", () => {
        for (const layout of ["info_panel", "boutique"]) {
            const cfg = freshEmpty();
            cfg.globals.footer = s("site_footer", { layout });
            expect(phoneCheck(cfg, STORE_NUMBER)?.status, layout).toBe("pass");
            cfg.globals.footer = s("site_footer", { layout, contact: { phone: "07712345678" } });
            expect(phoneCheck(cfg, NO_NUMBER)?.status, layout).toBe("pass");
        }
    });

    it("the default footer shows no phone, so a store with one is sent to the footer's layout", () => {
        const check = phoneCheck(freshEmpty(), STORE_NUMBER);
        expect(check?.status).toBe("warn");
        expect(check?.reason).toBe("not_in_footer");
        // The store has no footer of its own: the fix opens the default one.
        expect(check?.fix_action?.go_to).toEqual({
            kind: "section",
            page_id: "home",
            section_id: "__default_footer__",
            field: "layout",
        });
    });

    it("a stored bento footer shows its own phone nowhere either", () => {
        const cfg = freshEmpty();
        const footer = s("site_footer", { layout: "bento", contact: { phone: "07712345678" } });
        cfg.globals.footer = footer;
        expect(phoneCheck(cfg, NO_NUMBER)?.fix_action?.go_to).toEqual({
            kind: "section",
            page_id: "home",
            section_id: footer.id,
            field: "layout",
        });
    });

    it("a hidden footer shows no phone, in any layout: the fix opens it to be shown", () => {
        const cfg = freshEmpty();
        const footer = { ...s("site_footer", { layout: "info_panel" }), enabled: false };
        cfg.globals.footer = footer;
        const check = phoneCheck(cfg, STORE_NUMBER);
        expect(check?.status).toBe("warn");
        expect(check?.reason).toBe("footer_hidden");
        expect(check?.fix_action?.go_to).toEqual({ kind: "section", page_id: "home", section_id: footer.id });
    });

    it("with no number to show, asks for the store's number in Settings → Business", () => {
        const cfg = freshEmpty();
        cfg.globals.footer = s("site_footer", { layout: "info_panel", contact: { phone: "0770000000" } });
        const check = phoneCheck(cfg, NO_NUMBER);
        expect(check?.status).toBe("warn");
        expect(check?.reason).toBeUndefined();
        expect(check?.fix_action?.go_to).toEqual({ kind: "external", href: "/settings?section=business" });
    });
});

describe("runHealthChecks — og_image_set", () => {
    const status = (cfg: StoreConfigV2) =>
        runHealthChecks(cfg).checks.find((c) => c.id === "og_image_set")?.status;

    it("fails with no share image anywhere", () => {
        expect(status(freshEmpty())).toBe("fail");
    });

    it("passes on the home page's own SEO image (the storefront falls back to it)", () => {
        const cfg = freshEmpty();
        const home = cfg.pages.find((p) => p.page_id === "home");
        if (!home) throw new Error("fixture has no home page");
        home.meta = { ...home.meta, og_image_url: "https://cdn/home.jpg" };
        expect(status(cfg)).toBe("pass");
    });

    it("treats a blank brand image as missing", () => {
        const cfg = freshEmpty();
        cfg.brand_kit.identity.og_image_url = "  ";
        expect(status(cfg)).toBe("fail");
    });
});

describe("runHealthChecks — conversion checks see every section that does the job", () => {
    const status = (cfg: StoreConfigV2, id: string) =>
        runHealthChecks(cfg).checks.find((c) => c.id === id)?.status;

    function storeLikeScheniders(): StoreConfigV2 {
        const cfg = fullyPopulatedConfig();
        setPage(cfg, "home", [
            s("hero_card_float", { title_i18n: { ar: "أهلاً" } }),
            s("trust_badge_row", { items: [{ label_i18n: { ar: "الدفع عند الاستلام" } }] }),
            s("product_grid"),
            s("testimonial_cards", { items: [{ quote_i18n: { ar: "ممتاز" } }] }),
        ]);
        setPage(cfg, "product", [
            s("pdp_direct_order", { delivery_sla_i18n: { ar: "توصيل خلال 24 ساعة" } }),
            s("product_reviews"),
        ]);
        cfg.globals = {
            ...cfg.globals,
            footer: s("site_footer", {
                layout: "boutique",
                columns: [],
                show_cod_badge: true,
                newsletter: { enabled: true },
            }),
        };
        return cfg;
    }

    it("passes trust, testimonials, newsletter and delivery for a store built from the signature template", () => {
        const cfg = storeLikeScheniders();
        for (const id of [
            "home_has_trust_strip",
            "home_has_testimonials",
            "home_has_newsletter",
            "pdp_has_delivery_promise",
            "at_least_one_testimonial",
        ]) {
            expect(status(cfg, id), id).toBe("pass");
        }
    });

    it("a hidden trust row does not count", () => {
        const cfg = storeLikeScheniders();
        const home = cfg.pages.find((p) => p.page_id === "home");
        const row = home?.sections.find((x) => x.type === "trust_badge_row");
        if (row) row.enabled = false;
        expect(status(cfg, "home_has_trust_strip")).toBe("warn");
    });

    it("the bento footer has no newsletter row, so its newsletter settings do not count", () => {
        const cfg = storeLikeScheniders();
        const footer = cfg.globals?.footer;
        if (footer) footer.base = { ...footer.base, layout: "bento" };
        expect(status(cfg, "home_has_newsletter")).toBe("warn");
    });

    it("a look's opening, promises and trade list do the job of the hero, the trust row and the grid", () => {
        const cfg = freshEmpty();
        setPage(cfg, "home", [s("device_stage"), s("menu_list"), s("shop_promises")]);
        for (const id of ["home_has_hero", "home_has_product_grid", "home_has_trust_strip"]) {
            expect(status(cfg, id), id).toBe("pass");
        }
    });

    it("a room photo opens the page only in its hero layout", () => {
        const cfg = freshEmpty();
        setPage(cfg, "home", [s("shop_the_look", { layout: "hero" })]);
        expect(status(cfg, "home_has_hero")).toBe("pass");
        setPage(cfg, "home", [s("shop_the_look", { layout: "split" })]);
        expect(status(cfg, "home_has_hero")).toBe("fail");
    });

    it("a footer the template draws itself has a newsletter row, once it is switched on", () => {
        const cfg = freshEmpty();
        cfg.globals.footer = s("site_footer", { look_id: "t2_volt", layout: "bento", newsletter: { enabled: true } });
        expect(status(cfg, "home_has_newsletter")).toBe("pass");
        cfg.globals.footer = s("site_footer", { look_id: "t2_volt", layout: "bento", newsletter: { enabled: false } });
        expect(status(cfg, "home_has_newsletter")).toBe("warn");
    });

    it("calls a section empty only when it has words to write and none are written", () => {
        const cfg = freshEmpty();
        setPage(cfg, "home", [s("cart_bar", { show_total: true })]);
        expect(status(cfg, "every_section_enabled_has_content")).toBe("pass");
        for (const heading_i18n of [{}, { ar: " " }]) {
            setPage(cfg, "home", [s("founder_note", { heading_i18n })]);
            expect(status(cfg, "every_section_enabled_has_content")).toBe("warn");
        }
    });

    it("an order card with an empty delivery line does not count as a delivery promise", () => {
        const cfg = storeLikeScheniders();
        setPage(cfg, "product", [s("pdp_direct_order", { delivery_sla_i18n: { ar: " " } })]);
        expect(status(cfg, "pdp_has_delivery_promise")).toBe("warn");
    });
});

describe("runHealthChecks — the product page says when an order arrives, as the storefront shows it", () => {
    const status = (cfg: StoreConfigV2) =>
        runHealthChecks(cfg).checks.find((c) => c.id === "pdp_has_delivery_promise")?.status;
    const TIMED = { delivery_promise: { baghdad_hours: 24, provinces_hours: 72 } };
    const withProduct = (sections: SectionInstance[], commerce?: StoreConfigV2["commerce"]) => {
        const cfg = fullyPopulatedConfig();
        setPage(cfg, "product", sections);
        cfg.commerce = commerce;
        return cfg;
    };

    it("a delivery card says a time only when the shop set one in its settings or the merchant typed their own", () => {
        const card = s("delivery_promise", { heading_i18n: { ar: "وعد التوصيل" }, governorates_covered: ["Baghdad"] });
        expect(status(withProduct([card]))).toBe("warn");
        expect(status(withProduct([card], TIMED))).toBe("pass");
        expect(status(withProduct([card], { shipping: { rates: { BG: { fee_iqd: 4000, eta_hours: 12 } } } }))).toBe("pass");
        for (const own of [{ own_baghdad_hours: 12 }, { own_provinces_hours: 48 }, { own_baghdad_hours: 6, own_provinces_hours: 48 }]) {
            expect(status(withProduct([s("delivery_promise", own)])), JSON.stringify(own)).toBe("pass");
        }
    });

    it("a card stored with the seeded 6 and 48 hours says no time; a pair the merchant changed is theirs", () => {
        expect(status(withProduct([s("delivery_promise", { baghdad_hours: 6, provinces_hours: 48 })]))).toBe("warn");
        expect(status(withProduct([s("delivery_promise", { baghdad_hours: 6, provinces_hours: 72 })]))).toBe("pass");
        expect(status(withProduct([s("delivery_promise", { baghdad_hours: 6, provinces_hours: 48 })], TIMED))).toBe("pass");
    });

    it("an order card's own line counts; a seeded line says no time; left empty it says the time the shop set", () => {
        const seeded = { ar: "بغداد خلال يوم، وبقية المحافظات خلال 1–3 أيام", en: "Baghdad within a day, other governorates in 1–3 days" };
        expect(status(withProduct([s("pdp_direct_order", { delivery_sla_i18n: { ar: "نوصل بغداد بيومها" } })]))).toBe("pass");
        expect(status(withProduct([s("pdp_direct_order", { delivery_sla_i18n: seeded })]))).toBe("warn");
        expect(status(withProduct([s("pdp_direct_order", { delivery_sla_i18n: { ...seeded, ar: "نوصل بغداد بيومها" } })]))).toBe("pass");
        expect(status(withProduct([s("pdp_direct_order", { delivery_sla_i18n: seeded })], TIMED))).toBe("pass");
        expect(status(withProduct([s("pdp_direct_order", {})], TIMED))).toBe("pass");
        expect(status(withProduct([s("pdp_direct_order", {})]))).toBe("warn");
    });

    it("a line seeded in Arabic-Indic digits, as stores seeded before 16 Nov 2026 hold it, says no time either", () => {
        const seeded = { ar: "بغداد خلال يوم، وبقية المحافظات خلال ١–٣ أيام", en: "Baghdad within a day, other governorates in 1–3 days" };
        expect(status(withProduct([s("pdp_direct_order", { delivery_sla_i18n: seeded })]))).toBe("warn");
        expect(status(withProduct([s("pdp_direct_order", { delivery_sla_i18n: seeded })], TIMED))).toBe("pass");
    });

    it("a hidden card says nothing", () => {
        const card = s("delivery_promise", { own_baghdad_hours: 24 });
        card.enabled = false;
        expect(status(withProduct([card], TIMED))).toBe("warn");
    });

    const check = (cfg: StoreConfigV2) => runHealthChecks(cfg).checks.find((c) => c.id === "pdp_has_delivery_promise");

    it("with no time set, the fix opens Delivery fees, where the store's delivery time is set", () => {
        for (const sections of [[s("pdp_direct_order", {})], [s("pdp_buy_box", {})], [s("delivery_promise", {})]]) {
            const result = check(withProduct(sections, { shipping: { default_rate: { fee_iqd: 5000 } } }));
            expect(result?.status).toBe("warn");
            expect(result?.fix_action?.go_to).toEqual({ kind: "settings", key: "shipping" });
            expect(result?.reason).toBeUndefined();
        }
    });

    it("passes once a store-wide time is set on Delivery fees, Baghdad's alone or the other governorates' alone", () => {
        const fees = { default_rate: { fee_iqd: 5000 } };
        for (const delivery_promise of [{ baghdad_hours: 12 }, { provinces_hours: 72 }, { baghdad_hours: 12, provinces_hours: 72 }]) {
            for (const section of [s("pdp_direct_order", {}), s("pdp_buy_box", {}), s("delivery_promise", {})]) {
                expect(status(withProduct([section], { shipping: fees, delivery_promise })), `${section.type} ${JSON.stringify(delivery_promise)}`).toBe("pass");
            }
        }
    });

    it("the buy box's cash-on-delivery card says the time it shows; switched off, it says none", () => {
        expect(status(withProduct([s("pdp_buy_box", {})], TIMED))).toBe("pass");
        const result = check(withProduct([s("pdp_buy_box", { show_cod_card: false })], TIMED));
        expect(result?.status).toBe("warn");
        // A time is set and no section states it: the product page is where it is fixed.
        expect(result?.fix_action?.go_to).toEqual({ kind: "page", page_id: "product", open: "add_section" });
        expect(result?.reason).toBe("no_section");
    });

    it("a product page with no sections shows the store's own buy box, whose card says the time the shop set", () => {
        // withDefaultSections: the product's photos and its buy box, with
        // the buy box's cash-on-delivery card.
        expect(status(withProduct([], TIMED))).toBe("pass");
        const missing = withProduct([], TIMED);
        missing.pages = missing.pages.filter((p) => p.page_id !== "product");
        expect(status(missing)).toBe("pass");
        // No time set: the card says none, and the time is set on Delivery fees.
        const untimed = check(withProduct([]));
        expect(untimed?.status).toBe("warn");
        expect(untimed?.fix_action?.go_to).toEqual({ kind: "settings", key: "shipping" });
        // Every section hidden: the page shows nothing, and nothing stands in for it.
        const hidden = check(withProduct([{ ...s("pdp_buy_box", {}), enabled: false }], TIMED));
        expect(hidden?.status).toBe("warn");
        expect(hidden?.reason).toBe("no_section");
    });
});

describe("runHealthChecks — at_least_one_image_per_hero", () => {
    it("a hero that keeps its picture in bg_image_url has an image", () => {
        const cfg = fullyPopulatedConfig();
        setPage(cfg, "home", [s("hero_card_float", { bg_image_url: "https://cdn/hero.webp" })]);
        const c = runHealthChecks(cfg).checks.find((c) => c.id === "at_least_one_image_per_hero");
        expect(c?.status).toBe("pass");
    });

    it("opens the hero that needs a picture, on its own page", () => {
        const cfg = fullyPopulatedConfig();
        const hero = s("hero_card_float", {});
        setPage(cfg, "about", [hero]);
        const c = runHealthChecks(cfg).checks.find((c) => c.id === "at_least_one_image_per_hero");
        expect(c?.status).toBe("warn");
        // ...and points at the field the picture goes in.
        expect(c?.fix_action?.go_to).toEqual({
            kind: "section",
            page_id: "about",
            section_id: hero.id,
            field: "bg_image_url",
        });
    });
});

describe("runHealthChecks — brand_colors_readable", () => {
    const find = (cfg: ReturnType<typeof fullyPopulatedConfig>) =>
        runHealthChecks(cfg).checks.find((c) => c.id === "brand_colors_readable");

    it("passes dark text and a strong main colour on a light page", () => {
        const cfg = fullyPopulatedConfig();
        cfg.brand_kit = { ...cfg.brand_kit, colors: { ...cfg.brand_kit.colors, surface: "#ffffff", ink: "#111111", primary: "#1d4ed8" } };
        expect(find(cfg)?.status).toBe("pass");
    });

    it("passes a bright main colour: its buttons stand out, its labels and words take a shade that reads", () => {
        for (const [primary, surface] of [["#f7db17", "#fdf8ef"], ["#ffc21a", "#ebe5d8"], ["#d4a017", "#ffffff"]]) {
            const cfg = fullyPopulatedConfig();
            cfg.brand_kit = { ...cfg.brand_kit, colors: { ...cfg.brand_kit.colors, surface, ink: "#111111", primary } };
            expect(find(cfg)?.status, primary).toBe("pass");
        }
    });

    it("warns when buttons in the main colour hardly stand out from the page", () => {
        const cfg = fullyPopulatedConfig();
        cfg.brand_kit = { ...cfg.brand_kit, colors: { ...cfg.brand_kit.colors, surface: "#ffffff", ink: "#111111", primary: "#ffe4ec" } };
        const c = find(cfg);
        expect(c?.status).toBe("warn");
        expect(c?.fix_action?.go_to).toEqual({ kind: "settings", key: "brand_kit" });
    });

    it("fails when the main colour is all but the page's own", () => {
        const cfg = fullyPopulatedConfig();
        cfg.brand_kit = { ...cfg.brand_kit, colors: { ...cfg.brand_kit.colors, surface: "#fdf8ef", ink: "#111111", primary: "#f5efe0" } };
        const c = find(cfg);
        expect(c?.status).toBe("fail");
        expect(c?.blocks_publish).toBeUndefined();
    });

    it("fails when body text is too light to read", () => {
        const cfg = fullyPopulatedConfig();
        cfg.brand_kit = { ...cfg.brand_kit, colors: { ...cfg.brand_kit.colors, surface: "#ffffff", ink: "#aaaaaa", primary: "#1d4ed8" } };
        const c = find(cfg);
        expect(c?.status).toBe("fail");
        expect(c?.message).toMatch(/text/);
    });
});

describe("healthBand", () => {
    it("is great for a clean store", () => {
        const cfg = fullyPopulatedConfig();
        cfg.brand_kit = { ...cfg.brand_kit, colors: { ...cfg.brand_kit.colors, surface: "#ffffff", ink: "#111111", primary: "#1d4ed8" } };
        const report = runHealthChecks(cfg);
        expect(report.checks.some((c) => c.status === "fail")).toBe(false);
        expect(report.score).toBeGreaterThanOrEqual(85);
        expect(healthBand(report)).toBe("great");
    });

    it("caps a high score at almost while any check fails", () => {
        const cfg = fullyPopulatedConfig();
        cfg.brand_kit = { ...cfg.brand_kit, colors: { ...cfg.brand_kit.colors, surface: "#ffffff", ink: "#111111", primary: "#fdfdfd" } };
        const report = runHealthChecks(cfg);
        expect(report.score).toBeGreaterThanOrEqual(85);
        expect(healthBand(report)).toBe("almost");
    });

    it("is needs_work while a check blocks publish", () => {
        const report = runHealthChecks(fullyPopulatedConfig());
        const blocked = {
            ...report,
            checks: [{ ...report.checks[0], status: "fail" as const, blocks_publish: true }, ...report.checks.slice(1)],
        };
        expect(healthBand(blocked)).toBe("needs_work");
    });
});
