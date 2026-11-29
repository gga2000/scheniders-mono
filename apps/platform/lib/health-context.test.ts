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

    it("the store call number counts for the footer phone check", () => {
        const cfg = emptyStoreConfigV2();
        const ctx = healthContextFor({ store_config: null, contact_phone: "07801234567" }, cfg);
        expect(statusOf(runHealthChecks(cfg, ctx), "contact_phone_set")).toBe("pass");
    });

    it("still warns when the store shows no number at all", () => {
        const cfg = emptyStoreConfigV2();
        const ctx = healthContextFor({ store_config: null, contact_phone: null }, cfg);
        const report = runHealthChecks(cfg, ctx);
        expect(statusOf(report, "whatsapp_number_set")).toBe("warn");
        expect(statusOf(report, "contact_phone_set")).toBe("warn");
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

    it("links the contact page only when the config being edited shows one at /contact", () => {
        const cfg = emptyStoreConfigV2();
        // An empty contact page sends /contact to the pre-builder page.
        expect(policyFactsFor({ business_name: "Bag House" }, cfg).contactPage).toBe(false);
        const contact = cfg.pages.find((p) => p.page_id === "contact");
        if (!contact) throw new Error("no contact page in the empty config");
        contact.sections = [{ id: "c1", type: "faq_contact_split", enabled: true, base: {} }];
        expect(policyFactsFor({ business_name: "Bag House" }, cfg).contactPage).toBe(true);
    });
});
