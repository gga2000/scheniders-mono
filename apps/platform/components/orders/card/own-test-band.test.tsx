// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Order } from "@/types/order";

const state = vi.hoisted(() => ({ can: true, pending: false, own: true, mutate: vi.fn(), asked: [] as string[] }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => state.can }) }));
vi.mock("@/hooks/use-own-number-order", () => ({
    useOwnNumberOrder: (id: string) => {
        state.asked.push(id);
        return state.own;
    },
}));
vi.mock("@/hooks/use-make-order-real", () => ({ useMakeOrderReal: () => ({ mutate: state.mutate, isPending: state.pending }) }));

import { OwnTestBand } from "./own-test-band";

const order = (over: Partial<Order> = {}) => ({ id: "o1", status: "new", is_test: true, source: "storefront", ...over }) as Order;

beforeEach(() => {
    Object.assign(state, { can: true, pending: false, own: true, asked: [] });
    state.mutate.mockClear();
});
afterEach(cleanup);

describe("OwnTestBand", () => {
    it("says why the owner's own order is a test, and one press makes it real without opening the order", () => {
        const opened = vi.fn();
        render(<div onClick={opened}><OwnTestBand order={order()} /></div>);
        expect(screen.getByText("orders.ownTest.title")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "orders.ownTest.makeReal" }));
        expect(state.asked).toEqual(["o1"]);
        expect(state.mutate).toHaveBeenCalledTimes(1);
        expect(opened).not.toHaveBeenCalled();
    });

    it.each<[string, Partial<Order>]>([
        ["a shopper's order, or one that was made real", { is_test: false }],
        ["a practice order of the guide", { guide_practice: true }],
        ["a test typed by hand", { source: "manual" }],
    ])("is not there on %s, and asks nothing for it", (_what, over) => {
        const { container } = render(<OwnTestBand order={order(over)} />);
        expect(container.innerHTML).toBe("");
        expect(state.asked).toEqual([]);
    });

    it("is not there on a test order from the store's draft view, which came from no number of the shop", () => {
        state.own = false;
        const { container } = render(<OwnTestBand order={order()} />);
        expect(container.innerHTML).toBe("");
        expect(state.asked).toEqual(["o1"]);
    });

    it("keeps the words and drops the button for someone who may not edit orders", () => {
        state.can = false;
        render(<OwnTestBand order={order()} />);
        expect(screen.getByText("orders.ownTest.words")).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("takes one press, not two", () => {
        state.pending = true;
        render(<OwnTestBand order={order()} />);
        expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
    });
});
