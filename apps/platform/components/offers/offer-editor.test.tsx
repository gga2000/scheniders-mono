/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

const state = vi.hoisted(() => ({
    saveDeal: vi.fn<(v: unknown) => Promise<void>>(async () => {}),
    saveBumps: vi.fn<(v: unknown) => Promise<void>>(async () => {}),
}));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k), language: "ar" }),
}));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("next/link", () => ({
    default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/hooks/use-offers", () => ({
    useSaveDeal: () => ({ mutateAsync: state.saveDeal, isPending: false }),
    useSaveBumpGroup: () => ({ mutateAsync: state.saveBumps, isPending: false }),
}));

import { OfferEditor } from "./offer-editor";

const envoy = { id: "envoy", name: "Envoy", price: 24000, cost: 12397, status: "active", is_archived: false, is_supply: false, is_visible: true };
const fusion = { id: "fusion", name: "Fusion", price: 30000, cost: 15000, status: "active", is_archived: false, is_supply: false, is_visible: true };
const products = [envoy, fusion];

const envoyDeal = {
    id: "d1",
    name: null,
    offer_product_id: "envoy",
    trigger_product_ids: ["fusion"],
    trigger_category_ids: [],
    offer_price: 19000,
    window_minutes: 10,
    is_active: true,
    look: "story" as const,
    copy: { badge_i18n: { ar: "عرض نهاية السنة" }, headline_i18n: { ar: "حصّل هذا العطر بأقل من سعر الجملة!", en: "Less than wholesale!" } },
    last_chance_product_id: "envoy",
    last_chance_price: 19000,
    loss_confirmed_at: null,
    display_order: 0,
    starts_at: null,
    ends_at: null,
};

afterEach(() => {
    cleanup();
    state.saveDeal.mockClear();
    state.saveBumps.mockClear();
});

const open = (target: Parameters<typeof OfferEditor>[0]["target"]) =>
    render(<OfferEditor target={target} products={products} categories={[]} allBumps={[]} canSeeCost onClose={() => {}} />);

describe("OfferEditor", () => {
    it("makes an after-order offer for any order and shows what it earns", async () => {
        const { getByTestId } = open({ kind: "new", type: "after" });
        fireEvent.click(getByTestId("offers-offered-pick"));
        fireEvent.click(getByTestId("offers-pick-envoy"));
        fireEvent.change(getByTestId("offers-price"), { target: { value: "19,000" } });
        expect(getByTestId("offers-money-line").textContent).toContain("offers.ed.earns");
        fireEvent.click(getByTestId("offers-save-on"));
        await waitFor(() => expect(state.saveDeal).toHaveBeenCalledTimes(1));
        expect(state.saveDeal.mock.calls[0][0]).toMatchObject({
            id: null,
            input: { offer_product_id: "envoy", offer_price: 19000, trigger_product_ids: [], window_minutes: 10, look: "card", is_active: true, confirmLoss: false, copy: null },
        });
    });

    it("refuses a price at or above the store's", () => {
        const { getByTestId, getByRole } = open({ kind: "new", type: "after" });
        fireEvent.click(getByTestId("offers-offered-pick"));
        fireEvent.click(getByTestId("offers-pick-envoy"));
        fireEvent.change(getByTestId("offers-price"), { target: { value: "24000" } });
        fireEvent.click(getByTestId("offers-save-on"));
        expect(state.saveDeal).not.toHaveBeenCalled();
        expect(getByRole("alert").textContent).toContain("offers.ed.notBelow");
    });

    it("asks before switching on below cost, then saves with the confirmation", async () => {
        const { getByTestId } = open({ kind: "new", type: "after" });
        fireEvent.click(getByTestId("offers-offered-pick"));
        fireEvent.click(getByTestId("offers-pick-envoy"));
        fireEvent.change(getByTestId("offers-price"), { target: { value: "10000" } });
        fireEvent.click(getByTestId("offers-save-on"));
        expect(state.saveDeal).not.toHaveBeenCalled();
        expect(getByTestId("offers-loss-dialog").textContent).toContain("offers.loss.body");
        fireEvent.click(getByTestId("offers-loss-confirm"));
        await waitFor(() => expect(state.saveDeal).toHaveBeenCalledTimes(1));
        expect(state.saveDeal.mock.calls[0][0]).toMatchObject({ input: { offer_price: 10000, confirmLoss: true } });
    });

    it("saves a draft below cost without asking", async () => {
        const { getByTestId } = open({ kind: "new", type: "after" });
        fireEvent.click(getByTestId("offers-offered-pick"));
        fireEvent.click(getByTestId("offers-pick-envoy"));
        fireEvent.change(getByTestId("offers-price"), { target: { value: "10000" } });
        fireEvent.click(getByTestId("offers-save-draft"));
        await waitFor(() => expect(state.saveDeal).toHaveBeenCalledTimes(1));
        expect(state.saveDeal.mock.calls[0][0]).toMatchObject({ input: { is_active: false, confirmLoss: false } });
    });

    it("asks again when the database knows a loss the member cannot see", async () => {
        state.saveDeal.mockRejectedValueOnce({ message: "offer_below_cost", code: "P0001" });
        const { getByTestId } = render(
            <OfferEditor target={{ kind: "deal", row: envoyDeal }} products={[{ ...envoy, cost: null }, fusion]} categories={[]} allBumps={[]} canSeeCost={false} onClose={() => {}} />,
        );
        fireEvent.click(getByTestId("offers-save-on"));
        await waitFor(() => expect(getByTestId("offers-loss-dialog").textContent).toContain("offers.loss.bodyUnknown"));
        fireEvent.click(getByTestId("offers-loss-confirm"));
        await waitFor(() => expect(state.saveDeal).toHaveBeenCalledTimes(2));
        expect(state.saveDeal.mock.calls[1][0]).toMatchObject({ input: { confirmLoss: true } });
    });

    it("keeps Envoy's own words and changes only this language's headline", async () => {
        const { getByTestId, getByDisplayValue } = open({ kind: "deal", row: envoyDeal });
        expect(getByTestId("offers-look-story").getAttribute("aria-checked")).toBe("true");
        fireEvent.change(getByDisplayValue("حصّل هذا العطر بأقل من سعر الجملة!"), { target: { value: "عرض نهاية السنة على انفوي" } });
        fireEvent.click(getByTestId("offers-save-on"));
        await waitFor(() => expect(state.saveDeal).toHaveBeenCalledTimes(1));
        expect(state.saveDeal.mock.calls[0][0]).toMatchObject({
            id: "d1",
            input: {
                look: "story",
                last_chance_product_id: "envoy",
                last_chance_price: 19000,
                copy: { badge_i18n: { ar: "عرض نهاية السنة" }, headline_i18n: { ar: "عرض نهاية السنة على انفوي", en: "Less than wholesale!" } },
            },
        });
    });

    it("makes an order-form add-on for the products picked, at a percent off", async () => {
        const { getByTestId } = open({ kind: "new", type: "form" });
        fireEvent.click(getByTestId("offers-add-trigger"));
        fireEvent.click(getByTestId("offers-pick-fusion"));
        fireEvent.click(getByTestId("offers-offered-pick"));
        fireEvent.click(getByTestId("offers-pick-envoy"));
        fireEvent.click(getByTestId("offers-price-mode-percent"));
        fireEvent.change(getByTestId("offers-percent"), { target: { value: "20" } });
        fireEvent.click(getByTestId("offers-save-on"));
        await waitFor(() => expect(state.saveBumps).toHaveBeenCalledTimes(1));
        expect(state.saveBumps.mock.calls[0][0]).toMatchObject({
            previous: [],
            input: { trigger_product_ids: ["fusion"], bump_product_id: "envoy", discount_percentage: 20, fixed_price: null, is_active: true },
        });
    });

    it("needs a product they order for the form box", () => {
        const { getByTestId, getByRole } = open({ kind: "new", type: "form" });
        fireEvent.click(getByTestId("offers-offered-pick"));
        fireEvent.click(getByTestId("offers-pick-envoy"));
        fireEvent.change(getByTestId("offers-price"), { target: { value: "15000" } });
        fireEvent.click(getByTestId("offers-save-on"));
        expect(state.saveBumps).not.toHaveBeenCalled();
        expect(getByRole("alert").textContent).toContain("offers.ed.need.trigger");
    });

    it("saves no dates by default: from now, no end", async () => {
        const { getByTestId } = open({ kind: "new", type: "after" });
        fireEvent.click(getByTestId("offers-offered-pick"));
        fireEvent.click(getByTestId("offers-pick-envoy"));
        fireEvent.change(getByTestId("offers-price"), { target: { value: "19000" } });
        fireEvent.click(getByTestId("offers-save-on"));
        await waitFor(() => expect(state.saveDeal).toHaveBeenCalledTimes(1));
        expect(state.saveDeal.mock.calls[0][0]).toMatchObject({ input: { starts_at: null, ends_at: null } });
    });

    it("ends an offer on a picked day, at the end of that day in Baghdad", async () => {
        const { getByTestId } = open({ kind: "new", type: "after" });
        fireEvent.click(getByTestId("offers-offered-pick"));
        fireEvent.click(getByTestId("offers-pick-envoy"));
        fireEvent.change(getByTestId("offers-price"), { target: { value: "19000" } });
        fireEvent.click(getByTestId("offers-end-day"));
        fireEvent.change(getByTestId("offers-end-input"), { target: { value: "2099-12-31" } });
        fireEvent.click(getByTestId("offers-save-on"));
        await waitFor(() => expect(state.saveDeal).toHaveBeenCalledTimes(1));
        // 1 Jan 2100 00:00 Baghdad = 31 Dec 2099 21:00 UTC.
        expect(state.saveDeal.mock.calls[0][0]).toMatchObject({ input: { starts_at: null, ends_at: "2099-12-31T21:00:00.000Z" } });
    });

    it("refuses a last day that already passed", () => {
        const { getByTestId, getByRole } = open({ kind: "new", type: "after" });
        fireEvent.click(getByTestId("offers-offered-pick"));
        fireEvent.click(getByTestId("offers-pick-envoy"));
        fireEvent.change(getByTestId("offers-price"), { target: { value: "19000" } });
        fireEvent.click(getByTestId("offers-end-day"));
        fireEvent.change(getByTestId("offers-end-input"), { target: { value: "2020-01-01" } });
        fireEvent.click(getByTestId("offers-save-on"));
        expect(state.saveDeal).not.toHaveBeenCalled();
        expect(getByRole("alert").textContent).toContain("offers.ed.dates.ended");
    });

    it("starts a new offer from a recipe: the form add-on is 10% off", () => {
        const { getByTestId, queryByTestId } = open({ kind: "new", type: null });
        expect(queryByTestId("offers-type-form")).toBeNull();
        fireEvent.click(getByTestId("offers-recipe-form"));
        expect(getByTestId("offers-type-form").getAttribute("aria-checked")).toBe("true");
        expect((getByTestId("offers-percent") as HTMLInputElement).value).toBe("10");
    });

    it("the last-chance recipe turns the last chance on", () => {
        const { getByTestId } = open({ kind: "new", type: null });
        fireEvent.click(getByTestId("offers-recipe-after_last"));
        expect(getByTestId("offers-type-after").getAttribute("aria-checked")).toBe("true");
        expect(getByTestId("offers-last-price")).toBeTruthy();
    });

    it("starts from scratch with the kind picker", () => {
        const { getByTestId } = open({ kind: "new", type: null });
        fireEvent.click(getByTestId("offers-recipe-scratch"));
        expect(getByTestId("offers-type-after").getAttribute("aria-checked")).toBe("false");
    });
});
