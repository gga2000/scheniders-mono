// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOrderStore } from "@/store/use-order-store";
import { GrowFromCard } from "./grow-from-card";

const layers = () => document.querySelectorAll("[data-order-grow]");
let still = false;

function Page({ open, card = true, orderId = "a" }: { open: boolean; card?: boolean; orderId?: string }) {
    return (
        <>
            {card && <div data-order-row="a">زبون a</div>}
            <div data-order-row="b">زبون b</div>
            {open && (
                <div role="dialog" data-order-window="">
                    <GrowFromCard orderId={orderId} />
                    <header>#1001</header>
                </div>
            )}
        </>
    );
}

beforeEach(() => {
    still = false;
    vi.useFakeTimers();
    vi.stubGlobal("CSS", { escape: (id: string) => id });
    vi.stubGlobal("matchMedia", () => ({ matches: still }));
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 10, top: 20, right: 210, bottom: 100, width: 200, height: 80 } as DOMRect);
    Element.prototype.animate = vi.fn(() => ({ finished: new Promise(() => undefined), cancel: () => undefined }) as unknown as Animation);
    act(() => useOrderStore.getState().setIsModalOpen(true));
});
afterEach(() => {
    act(() => useOrderStore.getState().setIsModalOpen(false));
    cleanup();
    vi.advanceTimersByTime(1000);
    expect(layers()).toHaveLength(0);
    Reflect.deleteProperty(Element.prototype, "animate");
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("the order window grows out of its card", () => {
    it("starts on the card and folds a picture of itself back into it on close", () => {
        const { rerender } = render(<Page open />);
        expect(layers()).toHaveLength(1);
        expect(layers()[0].textContent).toBe("زبون a");
        act(() => useOrderStore.getState().setIsModalOpen(false));
        rerender(<Page open={false} />);
        expect(layers()).toHaveLength(1);
        expect(layers()[0].textContent).toBe("#1001");
        // The picture is not a second window for a test, a script or a screen reader.
        expect(document.querySelector("[role=dialog], [data-order-window]")).toBeNull();
    });

    it("another dialog taking its place does not fold it", () => {
        const { rerender } = render(<Page open />);
        rerender(<Page open={false} />);
        expect(layers()).toHaveLength(0);
    });

    it("keeps the plain entrance when the order has no card in view, or with reduced motion", () => {
        const { unmount } = render(<Page open card={false} />);
        expect(layers()).toHaveLength(0);
        unmount();
        still = true;
        render(<Page open />);
        expect(layers()).toHaveLength(0);
    });
});
