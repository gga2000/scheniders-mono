/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";
import type { Order } from "@/types/order";

const state = vi.hoisted(() => ({
    helperOn: true,
    plan: "growth",
    canEdit: true,
    rpc: vi.fn(async (_name: string, _args: unknown) => ({ data: null as unknown, error: null as unknown })),
}));

// The switches read from the database is not part of this test: as when it fails, the starting rule in code answers.
vi.mock("@/hooks/use-plan-switches", () => ({ usePlanSwitches: () => ({ data: undefined, isError: true }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k), language: "en" }),
}));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => state.canEdit }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: { plan: state.plan } }) }));
vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: (name: string, args: unknown) => state.rpc(name, args) } }));
vi.mock("@/hooks/use-products-crud", () => ({
    useProductsCrud: () => ({
        products: [
            { id: "fusion", name: "Fusion", price: 30000, status: "active", is_archived: false, is_supply: false, is_visible: true },
            { id: "envoy", name: "Envoy", price: 24000, status: "active", is_archived: false, is_supply: false, is_visible: true },
        ],
    }),
}));
vi.mock("@/hooks/use-offers", () => ({
    useOfferSettings: () => ({ data: { offers_paused: false, confirm_helper_enabled: state.helperOn } }),
    useOfferDeals: () => ({
        data: [
            {
                id: "d1",
                name: null,
                offer_product_id: "envoy",
                trigger_product_ids: ["fusion"],
                trigger_category_ids: [],
                offer_price: 19000,
                window_minutes: 10,
                is_active: true,
                look: "card",
                copy: null,
                last_chance_product_id: null,
                last_chance_price: null,
                loss_confirmed_at: null,
                display_order: 0,
            },
        ],
    }),
    useOfferBumps: () => ({ data: [] }),
}));

import { ConfirmHelperBox } from "./confirm-helper-box";

const order = {
    id: "o1",
    status: "new",
    needs_attention: false,
    version: 7,
    delivery_fee: 5000,
    items: [{ name: "Fusion", product_id: "fusion", price: 30000, quantity: 1 }],
} as unknown as Order;

afterEach(() => {
    cleanup();
    state.helperOn = true;
    state.plan = "growth";
    state.canEdit = true;
    state.rpc.mockClear();
});

describe("ConfirmHelperBox", () => {
    it("suggests the offer that fits the order", () => {
        const { getByTestId } = render(<ConfirmHelperBox order={order} onAdded={() => {}} />);
        expect(getByTestId("confirm-helper-suggest").textContent).toContain("orderDetail.helper.suggest Envoy");
    });

    it("stays away while the shop's switch is off, on the 9,000 plan, or for staff who cannot edit orders", () => {
        state.helperOn = false;
        expect(render(<ConfirmHelperBox order={order} onAdded={() => {}} />).queryByTestId("confirm-helper-box")).toBeNull();
        cleanup();
        state.helperOn = true;
        state.plan = "starter";
        expect(render(<ConfirmHelperBox order={order} onAdded={() => {}} />).queryByTestId("confirm-helper-box")).toBeNull();
        cleanup();
        state.plan = "growth";
        state.canEdit = false;
        expect(render(<ConfirmHelperBox order={order} onAdded={() => {}} />).queryByTestId("confirm-helper-box")).toBeNull();
    });

    it("adds it through the database at the order's version and hands back the new order", async () => {
        const line = { product_id: "envoy", name: "Envoy", price: 19000, quantity: 1, offer: { source: "deal", id: "d1", placement: "confirm_helper" } };
        state.rpc.mockResolvedValueOnce({ data: { price: 49000, version: 8, line }, error: null });
        const onAdded = vi.fn();
        const { getByTestId } = render(<ConfirmHelperBox order={order} onAdded={onAdded} />);
        fireEvent.click(getByTestId("confirm-helper-add"));
        await waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1));
        expect(state.rpc).toHaveBeenCalledWith("confirm_helper_add_line", { _order_id: "o1", _source: "deal", _offer_id: "d1", _version: 7 });
        expect(onAdded.mock.calls[0][0]).toMatchObject({ price: 49000, version: 8 });
        expect(onAdded.mock.calls[0][0].items).toHaveLength(2);
    });

    it("notes a no and closes", async () => {
        const { getByTestId, queryByTestId } = render(<ConfirmHelperBox order={order} onAdded={() => {}} />);
        fireEvent.click(getByTestId("confirm-helper-no"));
        await waitFor(() =>
            expect(state.rpc).toHaveBeenCalledWith("confirm_helper_note", { _order_id: "o1", _source: "deal", _offer_id: "d1", _event: "declined" }),
        );
        expect(queryByTestId("confirm-helper-box")).toBeNull();
    });
});
