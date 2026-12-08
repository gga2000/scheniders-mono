/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

const state = vi.hoisted(() => ({
    saveLadder: vi.fn<(v: unknown) => Promise<void>>(async () => {}),
}));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k), language: "ar" }),
}));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("@/hooks/use-offers", () => ({
    useSaveLadder: () => ({ mutateAsync: state.saveLadder, isPending: false }),
}));

import { QuantityEditor } from "./quantity-editor";

const fusion = { id: "fusion", name: "Fusion", price: 36750, cost: 10650, status: "active", is_archived: false, is_supply: false, is_visible: true };
const ladder = [
    { product_id: "fusion", min_quantity: 1, max_quantity: 1, price: 36750 },
    { product_id: "fusion", min_quantity: 2, max_quantity: null, price: 34250 },
];

const open = (over: Partial<Parameters<typeof QuantityEditor>[0]> = {}) =>
    render(<QuantityEditor productId="fusion" products={[fusion]} tiers={ladder} canSeeCost onClose={() => {}} {...over} />);

afterEach(() => {
    cleanup();
    state.saveLadder.mockReset();
    state.saveLadder.mockImplementation(async () => {});
});

describe("QuantityEditor", () => {
    it("opens a saved ladder as totals and saves the steps", async () => {
        const { getByTestId } = open();
        expect((getByTestId("offers-qty-total-0") as HTMLInputElement).value).toBe("68500");
        fireEvent.click(getByTestId("offers-qty-add-rung"));
        fireEvent.change(getByTestId("offers-qty-total-1"), { target: { value: "96,000" } });
        fireEvent.click(getByTestId("offers-qty-save"));
        await waitFor(() => expect(state.saveLadder).toHaveBeenCalledTimes(1));
        expect(state.saveLadder.mock.calls[0][0]).toEqual({
            productId: "fusion",
            confirmLoss: false,
            rungs: [
                { pieces: 2, total: 68500 },
                { pieces: 3, total: 96000 },
            ],
        });
    });

    it("starts a product with no ladder at about 7% and 12% off", () => {
        const { getByTestId } = open({ tiers: [] });
        expect((getByTestId("offers-qty-total-0") as HTMLInputElement).value).toBe("68500");
        expect((getByTestId("offers-qty-total-1") as HTMLInputElement).value).toBe("97000");
    });

    it("says what the shopper really pays when a total does not split into whole dinars", () => {
        const { getByTestId } = open();
        fireEvent.change(getByTestId("offers-qty-pieces-0"), { target: { value: "3" } });
        fireEvent.change(getByTestId("offers-qty-total-0"), { target: { value: "100000" } });
        expect(getByTestId("offers-qty-line-0").textContent).toMatch(/offers\.qty\.ed\.pays \S*99,999/);
    });

    it("refuses a step that is not cheaper per piece", () => {
        const { getByTestId, getByRole } = open();
        fireEvent.change(getByTestId("offers-qty-total-0"), { target: { value: "80000" } });
        fireEvent.click(getByTestId("offers-qty-save"));
        expect(state.saveLadder).not.toHaveBeenCalled();
        expect(getByRole("alert").textContent).toContain("offers.qty.err.not_cheaper");
    });

    it("asks before a step that sells below the highest cost of the product's options", async () => {
        const withOptions = { ...fusion, variants: [{ is_enabled: true, price: 36750, cost: 35000 }] };
        const { getByTestId, findByTestId } = open({ products: [withOptions] });
        fireEvent.click(getByTestId("offers-qty-save"));
        // Per piece: 35,000 cost, 34,250 a piece on 2.
        expect((await findByTestId("offers-loss-dialog")).textContent).toMatch(/offers\.qty\.loss\.body \W*750/);
        expect(state.saveLadder).not.toHaveBeenCalled();
        fireEvent.click(getByTestId("offers-loss-confirm"));
        await waitFor(() => expect(state.saveLadder).toHaveBeenCalledTimes(1));
        expect(state.saveLadder.mock.calls[0][0]).toMatchObject({ confirmLoss: true });
    });

    it("does not offer a ladder on options at different prices, but can still remove one", async () => {
        const mixed = { ...fusion, variants: [{ is_enabled: true, price: 36750 }, { is_enabled: true, price: 52000 }] };
        const { getByTestId, queryByTestId } = open({ products: [mixed] });
        expect(getByTestId("offers-qty-blocked").textContent).toContain("offers.qty.ed.optionPrices");
        expect(queryByTestId("offers-qty-rungs")).toBeNull();
        fireEvent.click(getByTestId("offers-qty-remove"));
        await waitFor(() => expect(state.saveLadder).toHaveBeenCalledWith({ productId: "fusion", rungs: [], confirmLoss: false }));
    });

    it("keeps the dialog open and says so when saving fails", async () => {
        state.saveLadder.mockRejectedValueOnce(new Error("network"));
        const onClose = vi.fn();
        const { getByTestId, findByRole } = open({ onClose });
        fireEvent.click(getByTestId("offers-qty-save"));
        expect((await findByRole("alert")).textContent).toContain("offers.saveFailed");
        expect(onClose).not.toHaveBeenCalled();
    });

    it("steps down from a cheaper one-piece price set in the product editor", async () => {
        const { getByTestId, getByText } = open({ tiers: [{ product_id: "fusion", min_quantity: 1, max_quantity: null, price: 30000 }] });
        expect(getByText((_, el) => el?.tagName === "P" && /^offers\.qty\.ed\.single \W*30,000/.test(el.textContent ?? ""))).toBeTruthy();
        fireEvent.change(getByTestId("offers-qty-total-0"), { target: { value: "62000" } });
        fireEvent.click(getByTestId("offers-qty-save"));
        await waitFor(() => expect(getByTestId("offers-qty-problem")).toBeTruthy());
        expect(state.saveLadder).not.toHaveBeenCalled();
    });

    it("a member who may not see cost is stopped by the server, then can confirm", async () => {
        state.saveLadder.mockRejectedValueOnce({ message: "offer_below_cost" });
        const { getByTestId, findByTestId } = open({ products: [{ ...fusion, cost: null }], canSeeCost: false });
        fireEvent.click(getByTestId("offers-qty-save"));
        expect((await findByTestId("offers-loss-dialog")).textContent).toContain("offers.qty.loss.bodyUnknown");
        fireEvent.click(getByTestId("offers-loss-confirm"));
        await waitFor(() => expect(state.saveLadder).toHaveBeenCalledTimes(2));
        expect(state.saveLadder.mock.calls[1][0]).toMatchObject({ confirmLoss: true });
    });

    it("asks for the product's cost first when none is saved", async () => {
        state.saveLadder.mockRejectedValueOnce({ message: "offer_cost_missing" });
        const { getByTestId, findByRole } = open();
        fireEvent.click(getByTestId("offers-qty-save"));
        expect((await findByRole("alert")).textContent).toContain("offers.qty.err.cost_missing");
    });

    it("shows a top the product page gave the ladder", () => {
        const { getByTestId } = open({ tiers: [{ product_id: "fusion", min_quantity: 2, max_quantity: 3, price: 34250 }] });
        expect(getByTestId("offers-qty-top").textContent).toContain("offers.qty.ed.top 3");
    });
});
