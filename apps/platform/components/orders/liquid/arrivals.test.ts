// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NewOrder, Teller } from "./new-order";

const H = vi.hoisted(() => ({
    arrive: vi.fn<(orders: readonly NewOrder[], teller: Teller, inList: boolean) => void>(),
    canPaint: true,
}));
vi.mock("./loaded", () => ({ liquidNow: () => (H.canPaint ? { arrive: H.arrive } : null) }));

import { showArrival } from "./arrivals";

const order = (id: string): NewOrder => ({ id, name: "Sara", city: null, total: 25000, photo: null, href: `/orders?order=${id}` });
const teller: Teller = { t: (key: string) => key, dir: "rtl", open: vi.fn(), landed: vi.fn<(orders: number) => void>() };
let lessMotion = false;
let hidden = false;

beforeEach(() => {
    H.arrive.mockClear();
    H.canPaint = true;
    lessMotion = hidden = false;
    vi.mocked(teller.landed).mockClear();
    vi.stubGlobal("matchMedia", () => ({ matches: lessMotion }));
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.replaceChildren();
    delete document.documentElement.dataset.screen;
});

const list = (openOn: string) => {
    document.body.innerHTML = `<button data-chip="all" aria-pressed="${openOn === "all"}"></button><button data-chip="new" aria-pressed="${openOn === "new"}"></button>
        <button data-chip="confirmed" aria-pressed="${openOn === "confirmed"}"></button><div><div data-order-row="x"></div></div>`;
};

describe("a new order arriving", () => {
    it("opens into its card only where the list on the page takes new orders", () => {
        for (const [openOn, inList] of [["all", true], ["new", true], ["confirmed", false]] as const) {
            list(openOn);
            expect(showArrival(order("a"), teller)).toBe(true);
            expect(H.arrive).toHaveBeenLastCalledWith([order("a")], teller, inList);
        }
        document.body.replaceChildren();
        showArrival(order("a"), teller);
        expect(H.arrive.mock.lastCall?.[2]).toBe(false);
    });

    it("is told another way with less motion, without a graphics card, and at the till", () => {
        lessMotion = true;
        expect(showArrival(order("a"), teller)).toBe(false);
        lessMotion = false;
        H.canPaint = false;
        expect(showArrival(order("a"), teller)).toBe(false);
        H.canPaint = true;
        document.documentElement.dataset.screen = "till";
        expect(showArrival(order("a"), teller)).toBe(false);
        expect(H.arrive).not.toHaveBeenCalled();
    });

    it("is left to the wall on the wall, where no money may show", () => {
        document.documentElement.dataset.screen = "wall";
        H.canPaint = false;
        expect(showArrival(order("a"), teller)).toBe(true);
        expect(H.arrive).not.toHaveBeenCalled();
        expect(teller.landed).toHaveBeenCalledWith(1);
    });

    it("waits for a tab nobody looks at, and then comes in with the others", () => {
        list("all");
        hidden = true;
        expect(showArrival(order("a"), teller)).toBe(true);
        expect(showArrival(order("b"), teller)).toBe(true);
        expect(H.arrive).not.toHaveBeenCalled();
        hidden = false;
        document.dispatchEvent(new Event("visibilitychange"));
        document.dispatchEvent(new Event("visibilitychange"));
        expect(H.arrive.mock.calls).toEqual([[[order("a"), order("b")], teller, false]]);
    });
});
