/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LiveShopPhone } from "./live-shop-phone";

const animate = vi.fn(() => ({ cancel: vi.fn() }));

beforeEach(() => {
    animate.mockClear();
    // jsdom has no Web Animations.
    Object.defineProperty(HTMLElement.prototype, "animate", { configurable: true, value: animate });
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(HTMLElement.prototype, "animate");
});

const phone = (covered: boolean, url = "https://noon.usefermi.com") => <LiveShopPhone url={url} name="Noon" title="Noon's shop" width={300} stroll covered={covered} />;

describe("LiveShopPhone: the stroll", () => {
    it("strolls down the shop once it has loaded", () => {
        render(phone(false));
        expect(animate).not.toHaveBeenCalled();
        fireEvent.load(screen.getByTitle("Noon's shop"));
        expect(animate).toHaveBeenCalledTimes(1);
    });

    it("loads behind a cover, and waits to stroll until the shop can be seen", () => {
        const { rerender } = render(phone(true));
        fireEvent.load(screen.getByTitle("Noon's shop"));
        expect(animate).not.toHaveBeenCalled();
        rerender(phone(false));
        expect(animate).toHaveBeenCalledTimes(1);
    });
});

describe("LiveShopPhone: another address", () => {
    it("opens it in a frame of its own: a frame sent on would leave a step in the browser's Back", () => {
        const { rerender } = render(phone(false));
        const before = screen.getByTitle("Noon's shop");
        fireEvent.load(before);
        expect(screen.queryByText("Noon")).toBeNull();

        rerender(phone(false, "https://noon.usefermi.com/?fresh=1"));
        const after = screen.getByTitle("Noon's shop");
        expect(after).not.toBe(before);
        expect(before.isConnected).toBe(false);
        // The shop's name stands there again until the new page has loaded.
        expect(screen.getByText("Noon")).toBeTruthy();
    });
});
