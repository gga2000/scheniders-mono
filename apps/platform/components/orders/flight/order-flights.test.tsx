// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/lib/supabase";
import { AwaitedCount } from "./awaited-count";
import { expectMove } from "./order-flight";
import { OrderFlights } from "./order-flights";
import { chipOf } from "./status-tag";

const order = (id: string, status: Order["status"]) => ({ id, status, customer_name: `زبون ${id}` }) as Order;
const flights = () => document.querySelectorAll("[data-order-flight]");
/** Besides the tag, a card closes or opens: its status's colour covers it. */
const hasCard = (flight: Element) => flight.children.length === 2;
const chip = (id: string) => document.querySelector(`[data-chip="${id}"]`)?.textContent;
let still = false;

/** The list, the status chips and the watcher, as the orders page puts them together. */
function Page({ orders, confirmed, fresh = 3, grid = false }: { orders: Order[]; confirmed: number; fresh?: number; grid?: boolean }) {
    const card = (o: Order) => <article key={o.id} id={o.id} data-testid={`card-${o.id}`}>{o.customer_name}</article>;
    return (
        <>
            <button data-chip="new"><svg /><AwaitedCount chip="new" value={fresh} /></button>
            <button data-chip="confirmed"><svg /><AwaitedCount chip="confirmed" value={confirmed} /></button>
            <OrderFlights orders={orders} />
            {grid
                ? orders.length > 0 && <div data-order-row={orders[0].id} data-order-grid={orders.map((o) => o.id).join(" ")}><div>{orders.map(card)}</div></div>
                : orders.map((o) => <div key={o.id} data-order-row={o.id}>{card(o)}</div>)}
        </>
    );
}

beforeEach(() => {
    still = false;
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: still, addEventListener: () => undefined, removeEventListener: () => undefined }));
    vi.stubGlobal("CSS", { escape: (id: string) => id });
    vi.stubGlobal("DOMMatrixReadOnly", class { m42 = 0; });
    // jsdom lays nothing out: every element is 200 by 80, at the top.
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 200, bottom: 80, width: 200, height: 80 } as DOMRect);
    Element.prototype.animate = vi.fn(() => ({ finished: new Promise(() => undefined), cancel: () => undefined }) as unknown as Animation);
});
afterEach(() => {
    cleanup();
    flights().forEach((flight) => flight.remove());
    Reflect.deleteProperty(Element.prototype, "animate");
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

const list = [order("a", "new"), order("b", "new"), order("c", "new")];
const left = [list[0], list[2]];
const moved = [list[0], order("b", "confirmed"), list[2]];

describe("an order flies to its new status", () => {
    it.each([false, true])("copies the card that left, and only that one (grid: %s)", (grid) => {
        const { rerender } = render(<Page orders={list} confirmed={6} grid={grid} />);
        act(() => expectMove(list[1], "confirmed"));
        rerender(<Page orders={left} confirmed={7} grid={grid} />);
        expect(flights()).toHaveLength(1);
        const copy = flights()[0].querySelector("article");
        expect(copy?.textContent).toBe("زبون b");
        // The copy never answers for the card: no id, no test id, hidden from screen readers.
        expect(copy?.id).toBe("");
        expect(screen.queryByTestId("card-b")).toBeNull();
        expect(flights()[0].getAttribute("aria-hidden")).toBe("true");
    });

    it("the chip's number waits for the landing", () => {
        const { rerender } = render(<Page orders={list} confirmed={6} />);
        act(() => expectMove(list[1], "confirmed"));
        rerender(<Page orders={left} confirmed={7} />);
        expect(chip("confirmed")).toContain("6");
        act(() => vi.advanceTimersByTime(700));
        expect(chip("confirmed")).toContain("7");
    });

    it("sends only the tag when the card stays in the list", () => {
        const { rerender } = render(<Page orders={list} confirmed={6} />);
        act(() => expectMove(list[1], "confirmed"));
        rerender(<Page orders={moved} confirmed={7} />);
        expect(flights()).toHaveLength(1);
        expect(hasCard(flights()[0])).toBe(false);
    });

    it("sends the tag alone when the list never showed the order", () => {
        render(<Page orders={left} confirmed={6} />);
        const land = expectMove(list[1], "confirmed");
        act(() => land(true));
        act(() => vi.advanceTimersByTime(250));
        expect(flights()).toHaveLength(0);
        act(() => vi.advanceTimersByTime(100));
        expect(flights()).toHaveLength(1);
        expect(hasCard(flights()[0])).toBe(false);
    });

    it("a refused change lets go of the chip and flies nowhere", () => {
        const { rerender } = render(<Page orders={list} confirmed={6} />);
        const land = expectMove(list[1], "confirmed");
        act(() => land(false));
        rerender(<Page orders={left} confirmed={9} />);
        act(() => vi.advanceTimersByTime(500));
        expect(flights()).toHaveLength(0);
        expect(chip("confirmed")).toContain("9");
    });

    it("an order that leaves for another reason does not fly", () => {
        const { rerender } = render(<Page orders={list} confirmed={6} />);
        rerender(<Page orders={left} confirmed={6} />);
        expect(flights()).toHaveLength(0);
    });

    it("a change that never reaches the list lets go of the chip", () => {
        const { rerender } = render(<Page orders={list} confirmed={6} />);
        act(() => expectMove(list[1], "confirmed"));
        act(() => vi.advanceTimersByTime(4100));
        rerender(<Page orders={left} confirmed={9} />);
        expect(flights()).toHaveLength(0);
        expect(chip("confirmed")).toContain("9");
    });

    it("nothing flies or waits with reduced motion", () => {
        still = true;
        const { rerender } = render(<Page orders={list} confirmed={6} />);
        act(() => expectMove(list[1], "confirmed"));
        rerender(<Page orders={left} confirmed={7} />);
        expect(flights()).toHaveLength(0);
        expect(chip("confirmed")).toContain("7");
    });
});

describe("an undo flies the order home", () => {
    /** Confirms `b` and lets its card land on the chip. */
    function confirm(after: Order[], grid = false) {
        const page = render(<Page orders={list} confirmed={6} grid={grid} />);
        act(() => expectMove(list[1], "confirmed")(true));
        page.rerender(<Page orders={after} confirmed={7} fresh={2} grid={grid} />);
        act(() => vi.advanceTimersByTime(700));
        flights().forEach((flight) => flight.remove());
        return page;
    }

    it.each([false, true])("opens into its card, back in the list (grid: %s)", (grid) => {
        const { rerender } = confirm(left, grid);
        act(() => expectMove(moved[1], "new")(true));
        rerender(<Page orders={list} confirmed={6} fresh={3} grid={grid} />);
        expect(flights()).toHaveLength(1);
        expect(hasCard(flights()[0])).toBe(true);
        // The real card is there from the start: nothing on the page is a copy of it.
        expect(screen.getAllByText("زبون b", { selector: "article" })).toHaveLength(1);
        // Its number comes back with it, not before.
        expect(chip("new")).toContain("2");
        act(() => vi.advanceTimersByTime(450));
        expect(chip("new")).toContain("3");
    });

    it("lands on the card that stayed in the list", () => {
        const { rerender } = confirm(moved);
        act(() => expectMove(moved[1], "new")(true));
        rerender(<Page orders={list} confirmed={6} fresh={3} />);
        expect(flights()).toHaveLength(1);
        expect(hasCard(flights()[0])).toBe(true);
    });

    it("goes from chip to chip when another list is open", () => {
        const { rerender } = confirm(left);
        rerender(<Page orders={[]} confirmed={7} fresh={2} />);
        act(() => expectMove(moved[1], "new")(true));
        act(() => vi.advanceTimersByTime(350));
        expect(flights()).toHaveLength(1);
        expect(hasCard(flights()[0])).toBe(false);
    });

    it("a second change of mind replaces the first", () => {
        const { rerender } = render(<Page orders={list} confirmed={6} />);
        const first = expectMove(list[1], "confirmed");
        const second = expectMove(moved[1], "new");
        act(() => first(false));
        act(() => second(true));
        rerender(<Page orders={[...list]} confirmed={6} />);
        act(() => vi.advanceTimersByTime(700));
        expect(flights()).toHaveLength(1);
        expect(chip("new")).toContain("3");
    });
});

it("a return waiting for pickup is counted with the confirmed orders", () => {
    expect(chipOf("return_pending")).toBe("confirmed");
    expect(chipOf("refund_delivered")).toBeNull();
});
