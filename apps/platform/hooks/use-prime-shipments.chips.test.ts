import { describe, expect, it } from "vitest";
import { chipViews, type BoardRows } from "./use-prime-shipments";

/*
 * The cards' chips are picked from the Prime board's rows, which also hold
 * parcels that closed today and orders in the trash.
 */
type Row = BoardRows[number];

const row = (id: string, status: string, over: Partial<Row> = {}, deleted_at: string | null = null): Row => ({
    order_id: id, case_id: 1, shipment_status: "ONWAY", step_code: null, step_name: null, sent_at: new Date(Date.now() - 86_400_000).toISOString(),
    receipt_amount_iqd: 25_000, shipment_charge: 5_000, checked_at: null, status_changed_at: null, push_needed_at: null, cancel_needed_at: null,
    push_error: null, cancelled_at: null, cancel_refused_at: null, resent_at: null, return_reason: null, postpone_reason: null, postponed_to: null,
    problem_checked_at: null, problem_checked_by: null, problem_note: null, failed_notice_sent_at: null, failed_notice_sent_by: null,
    orders: {
        id, order_id: id, customer_name: "زبون", governorate_code: undefined, city: undefined, phone: "07701234567", status, price: 25_000, delivery_fee: 5_000,
        discount_amount: undefined, payment_status: "cod", address_details: undefined, is_return: false, is_replacement: false, deleted_at,
    },
    ...over,
});

const LONG_AGO: Partial<Row> = { sent_at: new Date(Date.now() - 61 * 86_400_000).toISOString() };

describe("chipViews", () => {
    it("keeps parcels out with Prime or cancelled, trashed orders too, and drops closed and old cancelled ones", () => {
        const rows = [
            row("out", "in_transit"), row("ready", "confirmed"), row("cancelled", "cancelled"), row("trashed", "in_transit", {}, "2026-12-20T00:00:00Z"),
            row("delivered", "delivered"), row("old cancelled", "cancelled", LONG_AGO),
            // Still out after 60 days is the parcel that most needs a chip.
            row("old", "in_transit", LONG_AGO),
        ];
        expect([...chipViews(rows).keys()]).toEqual(["out", "ready", "cancelled", "trashed", "old"]);
    });

    it("builds the map once per read, however many cards ask", () => {
        const rows = [row("out", "in_transit")];
        expect(chipViews(rows)).toBe(chipViews(rows));
    });
});
