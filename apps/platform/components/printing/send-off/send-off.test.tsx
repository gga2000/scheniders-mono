// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import { SendOff } from "./send-off";

let still = false;
let cancelled = 0;

beforeEach(() => {
    still = false;
    cancelled = 0;
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: still, addEventListener: () => undefined, removeEventListener: () => undefined }));
    vi.stubGlobal("DOMMatrixReadOnly", class { m42 = 0; });
    Element.prototype.animate = vi.fn(() => ({ finished: new Promise(() => undefined), cancel: () => (cancelled += 1) }) as unknown as Animation);
});
afterEach(() => {
    cleanup();
    Reflect.deleteProperty(Element.prototype, "animate");
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const show = (count: number, waiting = false) => render(<LanguageProvider><SendOff count={count} waiting={waiting} /></LanguageProvider>);
const text = () => document.querySelector("[data-send-off]")?.textContent ?? "";
const boxes = () => document.querySelectorAll('[data-part="box"]').length;

describe("the van leaving the dispatch desk", () => {
    it("loads one box per order up to six, and the number is exact once they are in", () => {
        show(23);
        expect(boxes()).toBe(6);
        act(() => vi.advanceTimersByTime(3000));
        expect(text()).toContain("23");
        cleanup();
        show(2);
        expect(boxes()).toBe(2);
    });

    it("with reduced motion shows the end of the story at once", () => {
        still = true;
        show(8);
        expect(Element.prototype.animate).not.toHaveBeenCalled();
        expect(text()).toContain("8");
        expect(document.querySelector("[data-send-off] p.invisible")).toBeNull();
    });

    it("starts once the ship window is gone from over it", () => {
        const { rerender } = show(3, true);
        act(() => vi.advanceTimersByTime(3000));
        expect(Element.prototype.animate).not.toHaveBeenCalled();
        expect(document.querySelector("[data-send-off].invisible")).toBeTruthy();
        rerender(<LanguageProvider><SendOff count={3} /></LanguageProvider>);
        expect(Element.prototype.animate).toHaveBeenCalled();
        expect(document.querySelector("[data-send-off].invisible")).toBeNull();
    });

    it("stops when the desk moves on", () => {
        const { unmount } = show(3);
        const started = vi.mocked(Element.prototype.animate).mock.calls.length;
        unmount();
        expect(cancelled).toBeGreaterThanOrEqual(started);
    });
});
