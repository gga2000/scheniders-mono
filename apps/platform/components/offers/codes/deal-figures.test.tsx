// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEW_DRAFT } from "@/lib/offers/builder-model";

const h = vi.hoisted(() => ({ permissions: [] as string[], plans: undefined as unknown }));
const product = (id: string, price: number, cost: number) => ({ id, price, website_price: null, cost, is_archived: false, is_supply: false, status: "active" });

vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ role: "staff", permissions: h.permissions, isLoading: false }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string, vars?: { v?: string }) => (vars?.v ? `${key} ${vars.v}` : key), language: "ar" }) }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [product("small", 10_000, 4_000), product("middle", 25_000, 10_000), product("big", 90_000, 50_000)], pending: false }) }));
vi.mock("@/hooks/use-billing", () => ({ usePlanLimitsList: () => ({ data: h.plans }) }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: { plan: "team" } }) }));
vi.mock("@/hooks/use-store-shipping", () => ({ useStoreShipping: () => ({ data: null }) }));
vi.mock("@/components/settings/delivery-fees-summary", () => ({ governorateFees: () => [], feesAtAGlance: () => ({ baghdad: 5000, otherMax: 5000 }) }));

import { DealFigures } from "./deal-figures";

const tenOff = { ...NEW_DRAFT, minSubtotalIqd: null, rewardKind: "percent" as const, rewardValue: 10 };
const shown = () => screen.queryByTestId("offer-deal-figures")?.textContent ?? null;

beforeEach(() => {
    h.permissions = ["products.edit", "products.manage"];
    h.plans = [{ plan: "team", order_price_iqd: 55 }];
});
afterEach(cleanup);

describe("one order's figures", () => {
    it("counts what stays at the shop's middle price, or at the price of the product the link opens", () => {
        const { rerender } = render(<DealFigures offer={tenOff} commission={null} />);
        // 25,000 less 2,500 for the shopper, 10,000 cost and 55.
        expect(shown()).toMatch(/25,000.*2,500.*12,445/);
        expect(shown()).not.toContain("partnerGets");
        rerender(<DealFigures offer={tenOff} commission={{ kind: "fixed", value: 2000 }} productId="big" />);
        expect(shown()).toMatch(/90,000.*9,000.*2,000.*28,945/);
    });

    it("stays away when the figure would be missing something", () => {
        const { rerender } = render(<DealFigures offer={{ ...tenOff, minSubtotalIqd: 50_000 }} commission={null} />);
        expect(shown()).toBeNull();
        rerender(<DealFigures offer={null} commission={null} />);
        expect(shown()).toBeNull();
        h.plans = undefined;
        rerender(<DealFigures offer={tenOff} commission={null} />);
        expect(shown()).toBeNull();
    });

    it("never shows what a product costs to staff who may not see it", () => {
        h.permissions = ["products.edit"];
        const { container } = render(<DealFigures offer={tenOff} commission={null} />);
        expect(container.textContent).toBe("");
    });
});
