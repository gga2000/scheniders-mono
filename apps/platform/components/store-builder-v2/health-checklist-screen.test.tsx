/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import type { StoreConfigV2 } from "@scheniders/shared";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import { runHealthChecks, HEALTH_CHECKS } from "@scheniders/shared/health-rules";
import { EditorModeProvider } from "@/lib/editor-mode-context";
import { HealthChecklistScreen } from "./health-checklist-screen";

afterEach(() => {
    cleanup();
});

function freshEmpty(): StoreConfigV2 {
    return JSON.parse(JSON.stringify(emptyStoreConfigV2())) as StoreConfigV2;
}

function healthyConfig(): StoreConfigV2 {
    const cfg = freshEmpty();
    cfg.brand_kit.identity = {
        name: "Test",
        tagline: { en: "tag" },
        logo_url: "https://x/l.png",
        favicon_url: "https://x/f.ico",
        og_image_url: "https://x/og.jpg",
    };
    cfg.globals.analytics_pixels = {
        id: "p",
        type: "analytics_pixels",
        enabled: true,
        base: { meta_pixel_id: "123" },
    };
    cfg.globals.footer = {
        id: "f",
        type: "footer",
        enabled: true,
        base: {
            contact_phone: "+9647701234567",
            whatsapp_number: "+9647701234567",
            instagram_url: "https://instagram.com/x",
        },
    };
    for (const id of [
        "policy_privacy",
        "policy_shipping",
        "policy_returns",
        "policy_terms",
        "contact",
    ] as const) {
        const p = cfg.pages.find((p) => p.page_id === id);
        if (p) p.sections = [{ id: `${id}-1`, type: "about_block", enabled: true, base: { body: "x" } }];
    }
    const home = cfg.pages.find((p) => p.page_id === "home");
    if (home) {
        home.sections = [
            { id: "h1", type: "hero_image", enabled: true, base: { title: "Welcome", image_url: "https://x/h.jpg" } },
            { id: "h2", type: "product_grid", enabled: true, base: { title: "Picks" } },
            { id: "h3", type: "trust_strip", enabled: true, base: { pills: [{ label_i18n: { en: "Free shipping" } }] } },
        ];
        home.meta = { title: { en: "Test" }, description: { en: "desc" } };
    }
    const product = cfg.pages.find((p) => p.page_id === "product");
    if (product) product.sections = [{ id: "p1", type: "delivery_promise", enabled: true, base: { title: "Fast" } }];
    const cart = cfg.pages.find((p) => p.page_id === "cart");
    if (cart) cart.sections = [{ id: "c1", type: "promo_banner", enabled: true, base: { headline: "Free gift" } }];
    return cfg;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Tests                                                               */
/* ─────────────────────────────────────────────────────────────────── */

describe("HealthChecklistScreen", () => {
    it("renders the score donut with the right percentage", () => {
        const cfg = freshEmpty();
        const expected = runHealthChecks(cfg).score;
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
            />,
        );
        expect(screen.getByTestId("health-score-donut")).toBeTruthy();
        const value = screen.getByTestId("health-score-value");
        expect(value.textContent).toBe(String(expected));
    });

    it("renders one row per health check when filter is 'all'", () => {
        const cfg = freshEmpty();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
            />,
        );
        fireEvent.click(screen.getByTestId("health-filter-all"));
        const list = screen.getByTestId("health-check-list");
        const rows = list.querySelectorAll('[data-testid^="health-check-row-"]');
        expect(rows.length).toBe(HEALTH_CHECKS.length);
    });

    it("filter chip 'failing' hides passing rows", () => {
        const cfg = healthyConfig();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
            />,
        );
        // Default filter is "failing" (failing + warn).
        const list = screen.getByTestId("health-check-list");
        const rows = list.querySelectorAll('[data-testid^="health-check-row-"]');
        for (const r of rows) {
            const status = (r as HTMLElement).dataset.status;
            expect(status === "fail" || status === "warn").toBe(true);
        }
        // Now switch to "passing" and assert the inverse.
        fireEvent.click(screen.getByTestId("health-filter-passing"));
        const list2 = screen.getByTestId("health-check-list");
        const passingRows = list2.querySelectorAll('[data-testid^="health-check-row-"]');
        expect(passingRows.length).toBeGreaterThan(0);
        for (const r of passingRows) {
            expect((r as HTMLElement).dataset.status).toBe("pass");
        }
    });

    it("Fix button with kind=settings calls onSelectSetting with the key", () => {
        const cfg = freshEmpty();
        const onSelectSetting = vi.fn();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={onSelectSetting}
                onSelectPage={() => {}}
            />,
        );
        // Find a check whose fix_action is settings-bound. The empty
        // config's `og_image_set` failure points at brand_kit.
        const btn = screen.getByTestId("health-fix-og_image_set");
        fireEvent.click(btn);
        expect(onSelectSetting).toHaveBeenCalledWith("brand_kit");
    });

    it("Fix button with kind=page calls onSelectPage", () => {
        const cfg = freshEmpty();
        const onSelectPage = vi.fn();
        const onClose = vi.fn();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={onSelectPage}
                onClose={onClose}
            />,
        );
        // `home_has_content` fails on empty config → kind=page → home.
        const btn = screen.getByTestId("health-fix-home_has_content");
        fireEvent.click(btn);
        expect(onSelectPage).toHaveBeenCalledWith("home", undefined);
    });

    it("an empty policy page asks for the policy section, opening the page's section picker", () => {
        const cfg = freshEmpty();
        const onSelectPage = vi.fn();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={onSelectPage}
            />,
        );
        // The store shows the policy built from the shop's settings there,
        // so the page is unread, not empty. The merchant reviews it in its
        // section, so the row names the section to add from the picker.
        const row = screen.getByTestId("health-check-row-privacy_policy_has_content");
        expect(row.textContent).toContain("has no «Policy content» section");
        const btn = screen.getByTestId("health-fix-privacy_policy_has_content");
        expect(btn.textContent).toContain("Add policy section");
        fireEvent.click(btn);
        expect(onSelectPage).toHaveBeenCalledWith("policy_privacy", {
            tab: undefined,
            open: "add_section",
        });
    });

    it("an add-a-section fix opens the page with the section picker", () => {
        const cfg = freshEmpty();
        const onSelectPage = vi.fn();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={onSelectPage}
            />,
        );
        fireEvent.click(screen.getByTestId("health-fix-cart_has_promo_or_upsell"));
        expect(onSelectPage).toHaveBeenCalledWith("cart", {
            tab: undefined,
            open: "add_section",
        });
    });

    it("'Fix these first' banner appears when blocking failures exist, and says publishing still works (B11)", () => {
        const cfg = freshEmpty();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
            />,
        );
        const banner = screen.getByTestId("health-blocks-publish");
        expect(banner).toBeTruthy();
        expect(banner.textContent ?? "").toMatch(/Fix these first/);
        expect(banner.textContent ?? "").toMatch(/You can still publish/);
    });

    it("WhatsApp launch step captures the number inline (S3-01)", () => {
        const cfg = freshEmpty();
        const onSetWhatsappNumber = vi.fn();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
                hasPublished={false}
                onSetWhatsappNumber={onSetWhatsappNumber}
            />,
        );
        // The fix button opens the inline input instead of navigating.
        fireEvent.click(screen.getByTestId("health-launch-fix-whatsapp"));
        const inline = screen.getByTestId("health-launch-whatsapp-inline");
        const input = inline.querySelector("input") as HTMLInputElement;
        fireEvent.change(input, { target: { value: "0770 123-4567" } });
        fireEvent.click(screen.getByTestId("health-launch-whatsapp-save"));
        // Saved digits-only; spaces/dashes stripped.
        expect(onSetWhatsappNumber).toHaveBeenCalledWith("07701234567");
    });

    it("WhatsApp inline capture rejects an implausible number", () => {
        const cfg = freshEmpty();
        const onSetWhatsappNumber = vi.fn();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
                hasPublished={false}
                onSetWhatsappNumber={onSetWhatsappNumber}
            />,
        );
        fireEvent.click(screen.getByTestId("health-launch-fix-whatsapp"));
        const inline = screen.getByTestId("health-launch-whatsapp-inline");
        const input = inline.querySelector("input") as HTMLInputElement;
        fireEvent.change(input, { target: { value: "123" } });
        fireEvent.click(screen.getByTestId("health-launch-whatsapp-save"));
        expect(onSetWhatsappNumber).not.toHaveBeenCalled();
        expect(inline.querySelector('[role="alert"]')).toBeTruthy();
    });

    it("WhatsApp inline capture rejects a placeholder, which no WhatsApp button opens", () => {
        const cfg = freshEmpty();
        const onSetWhatsappNumber = vi.fn();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
                hasPublished={false}
                onSetWhatsappNumber={onSetWhatsappNumber}
            />,
        );
        fireEvent.click(screen.getByTestId("health-launch-fix-whatsapp"));
        const inline = screen.getByTestId("health-launch-whatsapp-inline");
        const input = inline.querySelector("input") as HTMLInputElement;
        fireEvent.change(input, { target: { value: "0770 000 0000" } });
        fireEvent.click(screen.getByTestId("health-launch-whatsapp-save"));
        expect(onSetWhatsappNumber).not.toHaveBeenCalled();
        expect(inline.querySelector('[role="alert"]')).toBeTruthy();
    });

    it("WhatsApp step is born completed when the config carries a number", () => {
        const cfg = freshEmpty();
        cfg.commerce = { whatsapp_number: "07701234567" };
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
                hasPublished={false}
                onSetWhatsappNumber={() => {}}
            />,
        );
        const step = screen.getByTestId("health-launch-step-whatsapp");
        expect((step as HTMLElement).dataset.done).toBe("true");
    });

    it("delivery-fee step appears while unset and captures inline (S3-09)", () => {
        const cfg = freshEmpty();
        const onSetDeliveryFee = vi.fn();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
                hasPublished={false}
                onSetDeliveryFee={onSetDeliveryFee}
            />,
        );
        fireEvent.click(screen.getByTestId("health-launch-fix-delivery"));
        const inline = screen.getByTestId("health-launch-delivery-inline");
        const input = inline.querySelector("input") as HTMLInputElement;
        fireEvent.change(input, { target: { value: "5000" } });
        fireEvent.click(screen.getByTestId("health-launch-delivery-save"));
        expect(onSetDeliveryFee).toHaveBeenCalledWith(5000);
    });

    it("delivery-fee step is absent when the fee is already configured (S3-09)", () => {
        const cfg = freshEmpty();
        cfg.commerce = { shipping: { default_rate: { fee_iqd: 5000 } } };
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
                hasPublished={false}
                onSetDeliveryFee={() => {}}
            />,
        );
        expect(screen.queryByTestId("health-launch-step-delivery")).toBeNull();
    });

    it("delivery-fee step treats free delivery ({ fee_iqd: 0 }) as configured (S3-09)", () => {
        const cfg = freshEmpty();
        // Live scheniders-iraq stores exactly this: free delivery is a
        // decision, not a missing answer.
        cfg.commerce = { shipping: { default_rate: { fee_iqd: 0 } } };
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
                hasPublished={false}
                onSetDeliveryFee={() => {}}
            />,
        );
        expect(screen.queryByTestId("health-launch-step-delivery")).toBeNull();
    });

    it("delivery-fee capture accepts 0 and rejects blanks and fractions (S3-09)", () => {
        const onSetDeliveryFee = vi.fn();
        render(
            <HealthChecklistScreen
                config={freshEmpty()}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
                hasPublished={false}
                onSetDeliveryFee={onSetDeliveryFee}
            />,
        );
        fireEvent.click(screen.getByTestId("health-launch-fix-delivery"));
        const input = screen
            .getByTestId("health-launch-delivery-inline")
            .querySelector("input") as HTMLInputElement;
        const save = (): void => {
            fireEvent.click(screen.getByTestId("health-launch-delivery-save"));
        };
        save();
        expect(onSetDeliveryFee).not.toHaveBeenCalled();
        expect(screen.getByRole("alert")).toBeTruthy();
        fireEvent.change(input, { target: { value: "2500.5" } });
        save();
        expect(onSetDeliveryFee).not.toHaveBeenCalled();
        fireEvent.change(input, { target: { value: "0" } });
        save();
        expect(onSetDeliveryFee).toHaveBeenCalledWith(0);
    });

    it("Simple mode shows the launch checklist only — no donut/filters/check list (S3-03)", () => {
        const cfg = freshEmpty();
        render(
            <EditorModeProvider value={{ mode: "simple", setMode: () => {} }}>
                <HealthChecklistScreen
                    config={cfg}
                    tenantName="Test"
                    onSelectSetting={() => {}}
                    onSelectPage={() => {}}
                    hasPublished={false}
                />
            </EditorModeProvider>,
        );
        expect(screen.getByTestId("health-launch-steps")).toBeTruthy();
        expect(screen.queryByTestId("health-score-donut")).toBeNull();
        expect(screen.queryByTestId("health-filter-all")).toBeNull();
        expect(screen.queryByTestId("health-check-list")).toBeNull();
        // Publish blockers stay actionable, and the Advanced hatch exists.
        expect(screen.getByTestId("health-simple-blocking-list")).toBeTruthy();
        expect(screen.getByTestId("health-simple-advanced-hatch")).toBeTruthy();
    });

    it("counts a policy page written from the shop's settings only once the merchant accepts it", () => {
        const cfg = healthyConfig();
        const shipping = cfg.pages.find((p) => p.page_id === "policy_shipping");
        if (!shipping) throw new Error("the empty config has a shipping policy page");
        // The seeded section with no text of the merchant's own: shoppers
        // see the policy written from the settings, nobody has read it.
        shipping.sections = [
            { id: "ship-1", type: "policy_content", enabled: true, base: { heading_i18n: {}, body_md_i18n: {} } },
        ];
        const onSelectSection = vi.fn();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
                onSelectSection={onSelectSection}
            />,
        );
        expect(screen.getByTestId("health-launch-step-policies").dataset.done).toBe("false");
        fireEvent.click(screen.getByTestId("health-launch-fix-policies"));
        expect(onSelectSection).toHaveBeenCalledWith("policy_shipping", "ship-1", undefined);
        const row = screen.getByTestId("health-check-row-shipping_policy_has_content");
        expect(row.dataset.status).toBe("warn");
        expect(row.textContent ?? "").toMatch(/written from your shop's settings/);
        expect(row.textContent ?? "").toMatch(/Review shipping policy/);
        cleanup();

        // Accepted: the step is done.
        shipping.sections[0].base = { ...shipping.sections[0].base, reviewed_at: "2026-11-29T10:00:00.000Z" };
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
                hasPublished={false}
            />,
        );
        expect(screen.getByTestId("health-launch-step-policies").dataset.done).toBe("true");
    });

    it("'Fix these first' banner is absent when no blocking failures exist", () => {
        const cfg = healthyConfig();
        render(
            <HealthChecklistScreen
                config={cfg}
                tenantName="Test"
                onSelectSetting={() => {}}
                onSelectPage={() => {}}
            />,
        );
        expect(screen.queryByTestId("health-blocks-publish")).toBeNull();
    });
});
