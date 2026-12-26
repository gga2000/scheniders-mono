/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, renderHook, fireEvent, cleanup, act } from "@testing-library/react";
import type { Order } from "@/lib/supabase";

vi.mock("@/components/providers/orders-provider", () => ({
    useOrdersContext: () => ({ updateOrder: async () => ({ success: true }) }),
}));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "ar" }) }));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => () => "" }));
vi.mock("@/hooks/use-auto-send-status", () => ({ useAutoSendStatus: () => ({ data: undefined }) }));

import { useOrderCardModel } from "./use-order-card-model";

const order = { id: "o1", order_id: "7682", customer_name: "Hussein", status: "in_transit", items: [] } as unknown as Order;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    cleanup();
});

function clickName(opts: { wide: boolean; compact?: 0 | 1 | 2; opensDetails?: boolean }) {
    vi.stubGlobal("matchMedia", () => ({ matches: opts.wide }));
    const onViewDetails = vi.fn();
    const { result } = renderHook(() =>
        useOrderCardModel({
            order,
            loadingId: null,
            onStatusUpdate: () => {},
            onViewDetails,
            onToggleSelection: () => {},
            compact: opts.compact,
        }),
    );
    const { getByText } = render(<>{result.current.editable("customer_name", "Hussein", "Hussein", undefined, opts.opensDetails)}</>);
    fireEvent.click(getByText("Hussein"));
    act(() => { vi.advanceTimersByTime(300); });
    return onViewDetails;
}

describe("editable field click on the order card", () => {
    it("opens the details on a computer, as a press anywhere on the card does", () => {
        expect(clickName({ wide: true })).toHaveBeenCalledWith(order);
    });

    it("does nothing on a phone, where the card has no press of its own", () => {
        expect(clickName({ wide: false })).not.toHaveBeenCalled();
    });

    it("opens the details on a phone from a customer name whose wrapper opens them", () => {
        // The full card's name wrapper opens the details itself; this span stops the click reaching it.
        expect(clickName({ wide: false, opensDetails: true })).toHaveBeenCalledWith(order);
    });

    it("opens the details on a phone from an ultra-compact card", () => {
        expect(clickName({ wide: false, compact: 2 })).toHaveBeenCalledWith(order);
    });
});
