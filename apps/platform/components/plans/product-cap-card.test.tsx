import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

/*
 * Start's product cap on the products page (Ali, 2026-12-10; look
 * 2026-12-11): nothing under 80%, a yellow reminder the merchant can hide for
 * the day from 80%, and a pink card at the cap that starts the upgrade.
 */

const state = vi.hoisted(() => ({
    cap: { used: 45, limit: 50 } as { used: number; limit: number } | null,
    playApp: false,
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ tenantId: "t-1" }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (k: string, p?: Record<string, unknown>) => (p ? `${k}:${JSON.stringify(p)}` : k),
        language: "ar",
    }),
    useTextDir: () => "rtl",
}));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => state.playApp }));
vi.mock("@/hooks/use-product-cap", () => ({ PRODUCT_CAP_WARN: 0.8, useProductCap: () => state.cap }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: { status: "active", plan: "starter" } }) }));
vi.mock("@/hooks/use-billing-lock", () => ({ useBillingLock: () => ({ data: { locked: false, can_pay: true } }) }));
vi.mock("@/hooks/use-billing", () => ({
    usePlanLimitsList: () => ({ data: [{ plan: "growth", base_price_iqd: 25000, order_price_iqd: 55, max_team_members: 3 }] }),
}));

const { ProductCapCard } = await import("./product-cap-card");
const { useUpgradeStore } = await import("@/store/use-upgrade-store");

beforeEach(() => {
    state.cap = { used: 45, limit: 50 };
    state.playApp = false;
    window.localStorage.clear();
    useUpgradeStore.getState().hide();
});
afterEach(cleanup);

describe("the product cap card", () => {
    it("shows nothing under 80% of the cap", () => {
        state.cap = { used: 39, limit: 50 };
        render(<ProductCapCard />);
        expect(screen.queryByTestId("product-cap-near")).toBeNull();
        expect(screen.queryByTestId("product-cap-full")).toBeNull();
    });

    it("from 80% shows the count, the meter and what is left, and opens the panel", () => {
        render(<ProductCapCard />);
        const card = screen.getByTestId("product-cap-near");
        expect(card.textContent).toContain("45");
        expect(card.textContent).toContain('gate.products.leftLine:{"count":5}');
        expect(screen.getByTestId("product-cap-meter").getAttribute("aria-valuenow")).toBe("45");
        fireEvent.click(screen.getByRole("button", { name: "gate.products.see" }));
        expect(useUpgradeStore.getState().feature).toBe("products.unlimited");
    });

    it("hides the reminder for the rest of the day", () => {
        render(<ProductCapCard />);
        fireEvent.click(screen.getByRole("button", { name: "gate.hideToday" }));
        expect(screen.queryByTestId("product-cap-near")).toBeNull();
        expect(window.localStorage.getItem("product-cap-near-hidden:t-1")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it("at the cap says what stays and starts the upgrade, and cannot be hidden", () => {
        state.cap = { used: 50, limit: 50 };
        window.localStorage.setItem("product-cap-near-hidden:t-1", "2000-01-01");
        render(<ProductCapCard />);
        const card = screen.getByTestId("product-cap-full");
        expect(card.textContent).toContain("gate.products.fullLine");
        expect(screen.getByTestId("upgrade-price").textContent).toContain("25,000");
        expect(screen.getByTestId("upgrade-move")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "gate.hideToday" })).toBeNull();
    });

    it("names no plan in Google Play's copy", () => {
        state.playApp = true;
        state.cap = { used: 50, limit: 50 };
        render(<ProductCapCard />);
        const card = screen.getByTestId("product-cap-near");
        expect(card.textContent).not.toMatch(/chipNear|leftLine|gate\.products\.see/);
        expect(screen.queryByTestId("upgrade-move")).toBeNull();
    });
});
