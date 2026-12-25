// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ShopperRequestRow } from "@/hooks/use-shopper-requests";
import type { Order } from "@/types/order";

const state = vi.hoisted(() => ({ rows: [] as unknown[], reads: 0, can: true }));

vi.mock("@/hooks/use-shopper-request-board", () => ({
    useCardShopperRequests: () => {
        state.reads += 1;
        return state.rows;
    },
}));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => state.can }) }));
vi.mock("@/hooks/use-shopper-requests", () => ({ useShopperRequests: () => ({ data: state.rows }) }));
// The early download needs a query client and has its own tests.
vi.mock("@/hooks/use-warm-when-quiet", () => ({ useWarmWhenQuiet: () => undefined }));
vi.mock("../shopper-request-answer", () => ({ ShopperRequestAnswer: () => <div data-testid="answer" /> }));
vi.mock("../shopper-tell-button", () => ({ ShopperTellButton: () => <div data-testid="whatsapp" /> }));

import { ShopperBand } from "./shopper-band";

const order = (over: Partial<Order>): Order => ({ id: "o1", order_id: "1001", status: "new", ...over }) as Order;
const row = (over: Record<string, unknown>) =>
    ({ id: "r1", order_id: "o1", kind: "not_home", details: { choice: "driver_note", note: "leave it with the guard" }, status: "open", reply: null, created_at: new Date().toISOString(), ...over }) as ShopperRequestRow;
const band = (kind: string) => document.querySelector(`[data-shopper-band="${kind}"]`);

beforeEach(() => {
    state.rows = [];
    state.reads = 0;
    state.can = true;
});
afterEach(cleanup);

describe("ShopperBand", () => {
    it("says nothing, and reads nothing, on an order the shopper did not touch", () => {
        const { container } = render(<ShopperBand order={order({})} />);
        expect(container.innerHTML).toBe("");
        expect(state.reads).toBe(0);
    });

    it("says in words what the shopper waits for, and answers under the card", async () => {
        state.rows = [row({})];
        const view = render(<ShopperBand order={order({ status: "in_transit", shopper_request: "not_home" })} />);
        expect(band("waiting")?.textContent).toContain("leave it with the guard");
        fireEvent.click(screen.getByRole("button"));
        expect(await screen.findByTestId("answer")).not.toBeNull();
        // The words stay on top while the answer is written.
        expect(band("answering")?.textContent).toContain("leave it with the guard");
        expect(screen.queryByTestId("whatsapp")).toBeNull();
        // Answered: the order waits for nothing, the WhatsApp step stays open.
        state.rows = [row({ status: "done", reply: "tomorrow at noon" })];
        view.rerender(<ShopperBand order={order({ status: "delivered", shopper_request: null })} />);
        expect(screen.queryByTestId("answer")).toBeNull();
        expect(screen.getByTestId("whatsapp")).not.toBeNull();
        expect(band("answering")?.textContent).toContain("orders.shopperRequest.youSaid");
        fireEvent.click(screen.getByRole("button"));
        expect(document.querySelector("[data-shopper-band]")).toBeNull();
    });

    it("shows a swap as what comes back and what goes out", () => {
        const piece = (name: string, variant_name: string) => ({ product_id: "p1", variant_id: variant_name, name, variant_name, price: 38000 });
        state.rows = [row({ kind: "exchange", details: { back: piece("Dress", "M"), want: piece("Dress", "L"), reason: "small" } })];
        render(<ShopperBand order={order({ status: "delivered", shopper_request: "exchange" })} />);
        expect(band("waiting")?.textContent).toContain("Dress (M)");
        expect(band("waiting")?.textContent).toContain("Dress (L)");
    });

    it("still shows the kind when the words are not read yet", () => {
        render(<ShopperBand order={order({ status: "confirmed", shopper_request: "cancel" })} />);
        expect(band("waiting")).not.toBeNull();
    });

    it("opens the order window on a phone instead", () => {
        const onOpen = vi.fn();
        render(<ShopperBand order={order({ status: "confirmed", shopper_request: "cancel" })} onOpen={onOpen} />);
        fireEvent.click(screen.getByRole("button"));
        expect(onOpen).toHaveBeenCalledOnce();
        expect(screen.queryByTestId("answer")).toBeNull();
    });

    it("gives no answer button to someone who may not edit orders", () => {
        state.can = false;
        render(<ShopperBand order={order({ status: "confirmed", shopper_request: "cancel" })} />);
        expect(band("waiting")).not.toBeNull();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("keeps what was agreed on the card while the parcel is on the road", () => {
        state.rows = [row({ status: "done" })];
        const view = render(<ShopperBand order={order({ status: "in_transit" })} />);
        expect(band("agreed")?.textContent).toContain("leave it with the guard");
        state.rows = [row({ status: "declined" })];
        view.rerender(<ShopperBand order={order({ status: "in_transit" })} />);
        expect(band("agreed")).toBeNull();
    });

    it("names what the shopper changed until the parcel leaves", () => {
        const view = render(<ShopperBand order={order({ status: "confirmed", shopper_edited: ["address", "phone"] })} />);
        expect(band("edited")).not.toBeNull();
        view.rerender(<ShopperBand order={order({ status: "in_transit", shopper_edited: ["address", "phone"] })} />);
        expect(band("edited")).toBeNull();
    });
});
