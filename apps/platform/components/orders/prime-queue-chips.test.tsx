// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useOrderStore } from "@/store/use-order-store";
import type { PrimeQueues } from "@/hooks/use-prime-queues";
import { PrimeQueueChips } from "./prime-queue-chips";

const state: { value: PrimeQueues } = {
    value: {
        connected: true,
        checked: true,
        failed: false,
        retry: () => {},
        data: null,
        queues: {
            fix: { problems: [], orderIds: ["a", "b", "c"], waiting: 2, byOrder: new Map() },
            back: { problems: [], orderIds: ["d"], waiting: 1, byOrder: new Map() },
        },
    },
};
vi.mock("@/hooks/use-prime-queues", () => ({ usePrimeQueues: () => state.value }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));

afterEach(() => {
    cleanup();
    useOrderStore.getState().setPrimeQueue(null);
    state.value = { ...state.value, connected: true, checked: true };
});

describe("PrimeQueueChips", () => {
    it("counts what nobody has handled and opens a queue", () => {
        render(<PrimeQueueChips />);
        const fix = screen.getByRole("button", { name: /orders.primeQueue.fix.label/ });
        expect(fix.getAttribute("data-chip-count")).toBe("2");
        expect(screen.getByRole("button", { name: /orders.primeQueue.back.label/ }).getAttribute("data-chip-count")).toBe("1");
        fireEvent.click(fix);
        expect(useOrderStore.getState().primeQueue).toBe("fix");
        fireEvent.click(fix);
        expect(useOrderStore.getState().primeQueue).toBeNull();
    });

    it("shows no number until the Prime board has loaded", () => {
        const loaded = state.value;
        state.value = { ...loaded, queues: null };
        render(<PrimeQueueChips />);
        expect(screen.getByRole("button", { name: /orders.primeQueue.fix.label/ }).getAttribute("data-chip-count")).toBeNull();
        state.value = loaded;
    });

    it("keeps its number while a queue is open", () => {
        useOrderStore.getState().setPrimeQueue("fix");
        render(<PrimeQueueChips />);
        expect(screen.getByRole("button", { name: /orders.primeQueue.fix.label/ }).getAttribute("data-chip-count")).toBe("2");
    });

    it("is not there without a Prime link", () => {
        state.value = { ...state.value, connected: false };
        render(<PrimeQueueChips />);
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("closes a queue kept from the last visit once the store has no Prime link, but not while the link is still being checked", () => {
        useOrderStore.getState().setPrimeQueue("fix");
        state.value = { ...state.value, connected: false, checked: false };
        const { rerender } = render(<PrimeQueueChips />);
        expect(useOrderStore.getState().primeQueue).toBe("fix");
        state.value = { ...state.value, connected: false, checked: true };
        rerender(<PrimeQueueChips />);
        expect(useOrderStore.getState().primeQueue).toBeNull();
    });

    it("keeps the open queue through a reload", () => {
        useOrderStore.getState().setPrimeQueue("back");
        const { partialize } = useOrderStore.persist.getOptions();
        expect(partialize?.(useOrderStore.getState())).toMatchObject({ primeQueue: "back" });
    });
});
