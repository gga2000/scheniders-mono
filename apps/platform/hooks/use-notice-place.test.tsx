// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useNoticePlace } from "./use-notice-place";

/** A window on the page, with the box a browser would give it. */
function openWindow(box: { left: number; top: number; width: number; height: number }, state = "open"): HTMLElement {
    const element = document.createElement("div");
    element.setAttribute("role", "dialog");
    element.dataset.state = state;
    element.getBoundingClientRect = () => new DOMRect(box.left, box.top, box.width, box.height);
    document.body.append(element);
    return element;
}
const ORDER_WINDOW = { left: 176, top: 37, width: 1160, height: 706 };
const CANCEL_WINDOW = { left: 532, top: 102, width: 448, height: 629 };

/** jsdom has no DOMRect. */
class Rect { constructor(public left: number, public top: number, public width: number, public height: number) {} get right() { return this.left + this.width; } }

describe("where the notices stand", () => {
    beforeEach(() => {
        window.innerWidth = 1512;
        globalThis.DOMRect = Rect as unknown as typeof DOMRect;
    });
    afterEach(() => {
        document.body.replaceChildren();
        delete document.documentElement.dataset.screen;
    });
    const place = (showing = true) => renderHook(({ on }) => useNoticePlace(on), { initialProps: { on: showing } });

    it("keeps to the top corner on a plain page", () => {
        expect(place().result.current).toBe("corner");
    });

    it("goes to the bottom while a window reaches that corner", () => {
        openWindow(ORDER_WINDOW);
        expect(place().result.current).toBe("bottom");
    });

    it("stays in the corner beside a small window in the middle, and over one on its way out", () => {
        openWindow(CANCEL_WINDOW);
        openWindow(ORDER_WINDOW, "closed");
        expect(place().result.current).toBe("corner");
    });

    it("gives way to a window opened under it, and does not jump back when that window closes", async () => {
        const { result } = place();
        let opened: HTMLElement | undefined;
        await act(async () => { opened = openWindow(ORDER_WINDOW); });
        expect(result.current).toBe("bottom");
        await act(async () => { opened?.remove(); });
        expect(result.current).toBe("bottom");
    });

    it("looks again when the next notice comes", () => {
        const opened = openWindow(ORDER_WINDOW);
        const { result, rerender } = place();
        rerender({ on: false });
        // The last one is still fading out down there.
        expect(result.current).toBe("bottom");
        opened.remove();
        rerender({ on: true });
        expect(result.current).toBe("corner");
    });

    it("leaves phones and the till as they are", () => {
        openWindow(ORDER_WINDOW);
        document.documentElement.dataset.screen = "till";
        expect(place().result.current).toBe("corner");
        delete document.documentElement.dataset.screen;
        window.innerWidth = 390;
        expect(place().result.current).toBe("corner");
    });
});
