import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/lib/supabase";
import { queriesOn, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/hooks/use-label-brand", () => ({ readLabelBrand: vi.fn(async () => ({ shop: null })) }));
vi.mock("@/lib/after-sale/label-pickups", () => ({ loadAfterSalePickups: async () => new Map() }));
vi.mock("@/lib/label-marks-load", () => ({ loadProductMarks: async () => new Map() }));
vi.mock("@/lib/shipping-labels", () => ({
    shippingLabelsDocument: (orders: Order[], _brand: unknown, _pickups: unknown, { autoPrint }: { autoPrint: boolean }) => `label of ${orders.map((o) => o.id).join(",")}${autoPrint ? ", prints itself" : ""}`,
}));

import { printOrderLabel } from "./print-order-label";

const row = (over: Partial<Order> = {}) =>
    ({ id: "o1", order_id: "4261225001", customer_name: "نور", phone: "07700000001", city: "بغداد", address_details: "الكرادة", items: [{ name: "عطر", quantity: 1, price: 1 }], status: "confirmed", print_count: 0, ...over }) as Order;

/** The order as the server has it now, and what the print function answers. */
function server(fresh: Order | null, record: { data: unknown; error: unknown } = { data: "batch-1", error: null }) {
    respond((query) => (query.target === "record_print_run" ? record : { data: fresh ? [fresh] : [], error: null }));
}

/** Prints the card's row; `log` holds what happened, in order. */
async function print(card: Pick<Order, "id" | "print_count"> = row()) {
    const log: string[] = [];
    const printWindow = { document: { open: () => {}, write: (html: string) => log.push(`written: ${html}`), close: () => {} } } as unknown as Window;
    const result = await printOrderLabel({ order: card, printWindow, queryClient: new QueryClient(), tenantId: "t1", onRecorded: (count) => log.push(`recorded: ${count}`) });
    return { result, log };
}

beforeEach(() => resetRecording());

describe("printing one order's label from its card", () => {
    it("records the print, then prints: the dialog pauses the page, so the card must read as printed first", async () => {
        server(row());
        expect(await print()).toEqual({
            result: { kind: "printed", printCount: 1 },
            log: ["recorded: 1", "written: label of o1, prints itself"],
        });
        expect(queriesOn("record_print_run")[0].rpcArgs).toMatchObject({ p_order_ids: ["o1"], p_print_type: "label", p_invoice_template: "dispatch" });
    });

    it("still prints when the print could not be recorded, and says so", async () => {
        server(row(), { data: null, error: { message: "timeout" } });
        expect(await print()).toEqual({
            result: { kind: "printed", printCount: 0, recordError: "timeout" },
            log: ["written: label of o1, prints itself"],
        });
    });

    it("prints a label again when the card already said that it was printed", async () => {
        server(row({ print_count: 1 }));
        expect((await print(row({ print_count: 1 }))).result).toEqual({ kind: "printed", printCount: 2 });
    });

    it.each([
        ["a colleague printed since the card was read", row({ print_count: 1 }), { kind: "printed_before", printCount: 1 }],
        ["a colleague cancelled", row({ status: "cancelled" }), { kind: "not_confirmed" }],
        ["was deleted", null, { kind: "not_found" }],
        ["has no phone any more", row({ phone: "" }), { kind: "incomplete" }],
    ] as const)("does not print one that %s", async (_what, fresh, expected) => {
        server(fresh as Order | null);
        expect(await print()).toEqual({ result: expected, log: [] });
        expect(queriesOn("record_print_run")).toEqual([]);
    });
});
