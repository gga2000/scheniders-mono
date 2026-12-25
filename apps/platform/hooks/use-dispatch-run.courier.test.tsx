// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { Order } from "@/lib/supabase";
import { respond } from "@/lib/__fixtures__/recording-supabase";

// New-merchant test, 29 Nov: a shop that picked another delivery company on
// the guide's courier stop still got «PDF + ملف برايم» and a Prime Excel file.

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
const toastSuccess = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/pdf-download", () => ({ downloadLabelPdf: vi.fn(async () => undefined) }));
vi.mock("@/lib/after-sale/label-pickups", () => ({ loadAfterSalePickups: vi.fn(async () => new Map()) }));
vi.mock("@/lib/shipping-labels", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/shipping-labels")>()),
    shippingLabelsDocument: () => "<html></html>",
}));

import { useDispatchRun } from "./use-dispatch-run";
import { shipsWithPrime } from "./use-dispatch-courier";

type RunOptions = Parameters<typeof useDispatchRun>[0];

function order(id: string): Order {
    return {
        id,
        order_id: id,
        customer_name: "x",
        phone: "07700000002",
        city: "Baghdad",
        address_details: "Karrada",
        items: [{ name: "Bag", quantity: 1, price: 1 }],
        price: 35000,
        status: "confirmed",
        is_test: false,
    } as Order;
}

function setup(withPrime: boolean) {
    const printing = {
        recordPrint: vi.fn(async () => ({ success: true })),
        downloadPrimeFile: vi.fn(async () => ({ success: true })),
        recordPrimeRun: vi.fn(async () => true),
    };
    const prime = { connected: false, send: vi.fn() };
    const bulkUpdateStatus = vi.fn(async (ids: string[]) => ({ count: ids.length, succeededIds: ids }));
    const { result } = renderHook(() =>
        useDispatchRun({
            printing: printing as unknown as RunOptions["printing"],
            bulkUpdateStatus,
            prime: prime as unknown as RunOptions["prime"],
            labelBrand: {} as RunOptions["labelBrand"],
            withPrime,
        }),
    );
    return { result, printing, prime, bulkUpdateStatus };
}

beforeEach(() => {
    toastSuccess.mockClear();
    // The desk looks at the orders' statuses again before it ships.
    respond((query) => ({ data: query.target === "orders" ? ["1", "2"].map((id) => ({ id, status: "confirmed" })) : [], error: null }));
});

describe("useDispatchRun for a shop on another delivery company", () => {
    it("ships the labels PDF alone: no Prime file, saved as a label run", async () => {
        const { result, printing, prime, bulkUpdateStatus } = setup(false);
        let shipped = false;
        await act(async () => {
            shipped = await result.current.ship([order("1"), order("2")], { moveToTransit: true });
        });
        expect(shipped).toBe(true);
        expect(printing.downloadPrimeFile).not.toHaveBeenCalled();
        expect(prime.send).not.toHaveBeenCalled();
        expect(printing.recordPrimeRun).not.toHaveBeenCalled();
        expect(printing.recordPrint).toHaveBeenCalledWith(["1", "2"], expect.any(String));
        expect(bulkUpdateStatus).toHaveBeenCalledWith(["1", "2"], "in_transit");
        expect(toastSuccess).toHaveBeenCalledWith("printing.movedOutTitle", "printing.handedOffLabelsBody");
    });

    it("«Download labels» with the move off downloads no Prime file either", async () => {
        const { result, printing, bulkUpdateStatus } = setup(false);
        await act(async () => {
            await result.current.ship([order("1")], { moveToTransit: false });
        });
        expect(printing.downloadPrimeFile).not.toHaveBeenCalled();
        expect(bulkUpdateStatus).not.toHaveBeenCalled();
        expect(toastSuccess).toHaveBeenCalledWith("printing.filesOnlyTitle", "printing.handedOffLabelsBody");
    });
});

describe("useDispatchRun with Prime (unchanged)", () => {
    it("still downloads the Prime file and saves a Prime run", async () => {
        const { result, printing } = setup(true);
        await act(async () => {
            await result.current.ship([order("1")], { moveToTransit: true });
        });
        expect(printing.downloadPrimeFile).toHaveBeenCalledTimes(1);
        expect(printing.recordPrimeRun).toHaveBeenCalledTimes(1);
        expect(printing.recordPrint).not.toHaveBeenCalled();
        expect(toastSuccess).toHaveBeenCalledWith("printing.handedOffTitle", "printing.handedOffBody");
    });
});

describe("shipsWithPrime", () => {
    it("labels PDF alone only for a shop known to be unlinked and on another company", () => {
        expect(shipsWithPrime({ checked: true, connected: false }, "other")).toBe(false);
        expect(shipsWithPrime({ checked: true, connected: false }, "prime")).toBe(true);
        expect(shipsWithPrime({ checked: true, connected: true }, "other")).toBe(true);
        // The link not known yet: the Prime file stays.
        expect(shipsWithPrime({ checked: false, connected: false }, "other")).toBe(true);
    });
});
