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
vi.mock("../shopper-requests", () => ({ ShopperRequests: () => <div data-testid="answer" /> }));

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

    it("says in words what the shopper waits for, and answers under the card", () => {
        state.rows = [row({})];
        const view = render(<ShopperBand order={order({ status: "in_transit", shopper_request: "not_home" })} />);
        expect(band("waiting")?.textContent).toContain("leave it with the guard");
        fireEvent.click(screen.getByRole("button"));
        expect(screen.getByTestId("answer")).not.toBeNull();
        // Answered: the order waits for nothing, the WhatsApp step stays open.
        view.rerender(<ShopperBand order={order({ status: "delivered", shopper_request: null })} />);
        expect(screen.getByTestId("answer")).not.toBeNull();
        expect(band("waiting")).toBeNull();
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
