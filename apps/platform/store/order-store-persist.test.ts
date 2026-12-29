// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOrderStore } from "./use-order-store";

const kept = () => JSON.parse(localStorage.getItem("orders-ui-store") ?? "{}").state?.toolbarCollapsed;

describe("what the Orders page remembers", () => {
    beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });
    afterEach(() => { vi.useRealTimers(); });

    it("is written once the changes stop", () => {
        useOrderStore.setState({ toolbarCollapsed: true });
        expect(kept()).toBeUndefined();
        vi.advanceTimersByTime(1000);
        expect(kept()).toBe(true);
    });

    it("is written at once when the page is left", () => {
        useOrderStore.setState({ toolbarCollapsed: false });
        window.dispatchEvent(new Event("pagehide"));
        expect(kept()).toBe(false);
    });

    it("is not written again by leaving when nothing waits", () => {
        localStorage.setItem("orders-ui-store", "{}");
        window.dispatchEvent(new Event("pagehide"));
        expect(localStorage.getItem("orders-ui-store")).toBe("{}");
    });
});
