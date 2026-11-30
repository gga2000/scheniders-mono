import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import { runHealthChecks } from "@scheniders/shared/health-rules";
import { healthContextFor, policyFactsFor } from "./health-context";

const statusOf = (report: ReturnType<typeof runHealthChecks>, id: string) =>
    report.checks.find((c) => c.id === id)?.status;

describe("healthContextFor", () => {
    it("a WhatsApp number kept in Settings counts, as the storefront shows it", () => {
        const cfg = emptyStoreConfigV2();
        const ctx = healthContextFor(
            { store_config: { contact: { whatsapp_number: "07779703832" } }, contact_phone: null },
            cfg,
        );
        expect(ctx.whatsapp).toBe("07779703832");
        expect(statusOf(runHealthChecks(cfg, ctx), "whatsapp_number_set")).toBe("pass");
    });

    it("a share image kept in the old SEO settings counts, as the storefront uses it", () => {
        const cfg = emptyStoreConfigV2();
        const withImage = healthContextFor(
            { store_config: { seo: { og_image_url: "https://x/og.jpg" } }, contact_phone: null },
            cfg,
        );
        expect(statusOf(runHealthChecks(cfg, withImage), "og_image_set")).toBe("pass");
        const none = healthContextFor({ store_config: null, contact_phone: null }, cfg);
        expect(statusOf(runHealthChecks(cfg, none), "og_image_set")).toBe("fail");
    });

    it("the store call number counts for the footer phone check in a footer that shows one", () => {
        const cfg = emptyStoreConfigV2();
        const ctx = healthContextFor({ store_config: null, contact_phone: "07801234567" }, cfg);
        // The default footer (Classic dark) has no phone line: the check
        // sends the merchant to its layout, not to add a number.
        const shown = runHealthChecks(cfg, ctx).checks.find((c) => c.id === "contact_phone_set");
        expect(shown?.reason).toBe("not_in_footer");
        cfg.globals.footer = { id: "ftr", type: "site_footer", enabled: true, base: { layout: "info_panel" } };
        expect(statusOf(runHealthChecks(cfg, ctx), "contact_phone_set")).toBe("pass");
    });

    it("still warns when the store shows no number at all", () => {
        const cfg = emptyStoreConfigV2();
        const ctx = healthContextFor({ store_config: null, contact_phone: null }, cfg);
        const report = runHealthChecks(cfg, ctx);
        expect(statusOf(report, "whatsapp_number_set")).toBe("warn");
        expect(statusOf(report, "contact_phone_set")).toBe("warn");
    });

    it("an empty contact page passes once the store shows a number kept in Settings", () => {
        const cfg = emptyStoreConfigV2();
        const ctx = healthContextFor(
            { store_config: { contact: { whatsapp_number: "07779703832" } }, contact_phone: null },
            cfg,
        );
        expect(statusOf(runHealthChecks(cfg, ctx), "contact_page_populated")).toBe("pass");
    });

    it("a placeholder number the storefront never shows leaves the contact page with no way to reach the shop", () => {
        const cfg = emptyStoreConfigV2();
        cfg.commerce = { whatsapp_number: "07700000000" };
        const ctx = healthContextFor(
            { store_config: { contact: { whatsapp_number: "07700000000" } }, contact_phone: "07700000000" },
            cfg,
        );
        const check = runHealthChecks(cfg, ctx).checks.find((c) => c.id === "contact_page_populated");
        expect(check?.status).toBe("warn");
        expect(check?.reason).toBe("no_number");
    });

    it("a placeholder WhatsApp is not a WhatsApp that is set, as the contact page check says", () => {
        // mtjr-tjryby-claude as read on 30 Nov 2026.
        const cfg = emptyStoreConfigV2();
        cfg.commerce = { whatsapp_number: "07700000000" };
        const ctx = healthContextFor(
            { store_config: { contact: { whatsapp_number: "07700000000" } }, contact_phone: "07700000000" },
            cfg,
        );
        expect(ctx.whatsapp).toBeNull();
        expect(statusOf(runHealthChecks(cfg, ctx), "whatsapp_number_set")).toBe("warn");
    });
});

describe("policyFactsFor", () => {
    it("reads what the storefront's policy pages are written from", () => {
        const cfg = emptyStoreConfigV2();
        cfg.brand_kit.identity.name = "  بيت الحقائب ";
        cfg.commerce = { shipping: { default_rate: { fee_iqd: 4_000 } } };
        const facts = policyFactsFor(
            {
                business_name: "Signup name",
                contact_fields: { store_config: { contact: { whatsapp_number: "07802301677" } }, contact_phone: "07712345678" },
            },
            cfg,
        );
        // The brand kit name wins over the signup name, as in the header.
        expect(facts.shopName).toBe("بيت الحقائب");
        expect(facts.commerce).toBe(cfg.commerce);
        expect(facts.whatsapp).toBe("07802301677");
        expect(facts.phone).toBe("07712345678");
    });

    it("falls back to the signup name, and to no numbers outside the editor", () => {
        const facts = policyFactsFor({ business_name: "Bag House" }, emptyStoreConfigV2());
        expect(facts.shopName).toBe("Bag House");
        expect(facts.whatsapp).toBeNull();
        expect(facts.phone).toBeNull();
    });
});
