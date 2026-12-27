// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { UnpackedParcel } from "@/lib/returns/unpacked";
import { ReturnUnpack } from "./return-unpack";

let still = false;
beforeEach(() => {
    still = false;
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: still, addEventListener: () => undefined, removeEventListener: () => undefined }));
    vi.stubGlobal("DOMMatrixReadOnly", class { m42 = 0; });
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const parcels: UnpackedParcel[] = [{
    orderId: "o1", orderNumber: "77", items: [],
    destinations: [{ product_id: "a", quantity: 9, dest: "restock" }, { product_id: "b", quantity: 1, dest: "write_off" }],
}];
const onDone = vi.fn();
const scene = (waiting = false) => (
    <LanguageProvider>
        <ReturnUnpack parcels={parcels} totals={{ restock: 12, open_box: 0, write_off: 1 }} waiting={waiting} onStart={() => undefined} onDone={onDone} />
    </LanguageProvider>
);
const text = () => document.querySelector("[data-return-unpack]")?.textContent ?? "";
const pieces = () => document.querySelectorAll("[data-unpack-piece]").length;

describe("a returned parcel being unpacked", () => {
    it("draws a few pieces of a big parcel, ends on the exact counts and goes by itself", () => {
        onDone.mockClear();
        render(scene());
        expect(pieces()).toBe(6);
        expect(text()).toContain("3");
        act(() => vi.advanceTimersByTime(2_500));
        expect(text()).toContain("12");
        act(() => vi.advanceTimersByTime(2_000));
        act(() => vi.advanceTimersByTime(500));
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("waits while a window covers the page", () => {
        const { rerender } = render(scene(true));
        act(() => vi.advanceTimersByTime(5_000));
        expect(document.querySelector("[data-return-unpack]")).toBeNull();
        rerender(scene());
        expect(pieces()).toBe(6);
    });

    it("with reduced motion the counts are right at once", () => {
        still = true;
        render(scene());
        act(() => vi.advanceTimersByTime(1));
        expect(text()).toContain("12");
    });
});
