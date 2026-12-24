import { describe, expect, it } from "vitest";
import { buildBoardData, type BoardRows } from "./use-prime-board";

/*
 * Money N-04: a parcel where the driver pays the customer (a refund, or a
 * replacement cheaper than the item it swaps) goes to Prime with the 1 IQD
 * placeholder on its receipt. The Prime page's cash handed over today, on the
 * road and delivered today added it for each such parcel; it counts 0.
 */

/** 2026-11-04 12:00 in Baghdad. */
const NOW = Date.parse("2026-11-04T09:00:00Z");

type Row = BoardRows[number];

const shipment = (orderId: string, receipt: number | null, over: Partial<Row> = {}): Omit<Row, "orders"> => ({
    order_id: orderId,
    case_id: 1,
    shipment_status: "ONWAY",
    step_code: "NEW_ONWAY",
    step_name: null,
    sent_at: "2026-11-04T06:00:00Z",
    receipt_amount_iqd: receipt,
    shipment_charge: 5_000,
    checked_at: "2026-11-04T08:55:00Z",
    status_changed_at: "2026-11-04T07:00:00Z",
    push_needed_at: null,
    cancel_needed_at: null,
    push_error: null,
    cancelled_at: null,
    cancel_refused_at: null,
    resent_at: null,
    return_reason: null,
    postpone_reason: null,
    postponed_to: null,
    problem_checked_at: null,
    problem_checked_by: null,
    problem_note: null,
    failed_notice_sent_at: null,
    failed_notice_sent_by: null,
    ...over,
});

const order = (id: string, over: Partial<Row["orders"]>): Row["orders"] => ({
    id,
    order_id: id,
    customer_name: "زبون",
    governorate_code: undefined,
    city: undefined,
    phone: "07701234567",
    status: "in_transit",
    price: 25_000,
    delivery_fee: 5_000,
    discount_amount: undefined,
    payment_status: "cod",
    address_details: undefined,
    is_return: false,
    is_replacement: false,
    deleted_at: null,
    ...over,
});

const row = (id: string, receipt: number | null, orderOver: Partial<Row["orders"]> = {}, over: Partial<Row> = {}): Row => ({
    ...shipment(id, receipt, over),
    orders: order(id, orderOver),
});

describe("buildBoardData cash", () => {
    it("counts 0 for the placeholder on a refund and on a swap that pays the customer, on the road and handed over today", () => {
        const data = buildBoardData(
            [
                row("sale", 30_000),
                row("refund", 1, { price: -20_000, delivery_fee: 0, is_return: true }),
                row("swap", 1, { price: -5_000, delivery_fee: 0, is_replacement: true }),
            ],
            NOW,
        );
        expect(data.board.cash.on_road).toBe(30_000);
        expect(data.board.cash.handed_today).toBe(30_000);
        expect(data.cash.get("refund")).toBe(0);
        expect(data.cash.get("swap")).toBe(0);
    });

    it("counts 0 for the placeholder on a refund delivered today", () => {
        const delivered = { shipment_status: "DELIVERED", step_code: "DLEIVERD" };
        const data = buildBoardData(
            [
                row("sale", 30_000, { status: "delivered" }, delivered),
                row("refund", 1, { status: "delivered", price: -20_000, delivery_fee: 0, is_return: true }, delivered),
            ],
            NOW,
        );
        expect(data.board.lists.delivered_today).toEqual(["sale", "refund"]);
        expect(data.board.cash.delivered_today).toBe(30_000);
    });

    it("still counts a sale's receipt, a swap that collects, and the cash at the door when Prime has no amount yet", () => {
        const data = buildBoardData(
            [
                row("sale", 1),
                row("dearer-swap", 10_000, { price: 7_000, delivery_fee: 3_000, is_replacement: true }),
                row("not-reported", null, { price: 15_000, delivery_fee: 5_000 }),
            ],
            NOW,
        );
        expect(data.cash.get("sale")).toBe(1);
        expect(data.board.cash.on_road).toBe(1 + 10_000 + 20_000);
    });
});
