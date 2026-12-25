import { describe, expect, it, vi } from "vitest";
import { announcePrimeDeliveries, syncPrimeCases, syncPrimeTenant } from "./sync";
import type { PrimeCaseMovement, PrimeClient, PrimeShipmentInfo } from "./client";

type Call = { table: string; op: "select" | "update" | "insert"; payload?: Record<string, unknown>; rows?: Record<string, unknown>[]; filters: [string, string, unknown][] };

/**
 * A stand-in for the service client: records every query and answers selects
 * on prime_shipments with `tracked` (open orders) first, `closed` (orders a
 * person closed while still flagged) second and `refusedCancels` (cancelled
 * orders Prime already had) third, `takenIn` (returns the desk took in that
 * are still open at Prime) fourth, `delivered` (delivered orders Prime has
 * not paid for yet) fifth, `returning` (sales staff set to coming back) sixth,
 * and order updates with
 * `orderUpdateRows` (0 = a person changed the order meanwhile, so the version
 * guard matched nothing).
 */
function fakeDb(tracked: unknown[], orderUpdateRows = 1, closed: unknown[] = [], refusedCancels: unknown[] = [], takenIn: unknown[] = [], delivered: unknown[] = [], returning: unknown[] = []) {
    const calls: Call[] = [];
    let shipmentSelects = 0;
    const from = (table: string) => {
        const call: Call = { table, op: "select", filters: [] };
        calls.push(call);
        let page: [number, number] = [0, 999];
        const builder = {
            select: () => builder,
            update: (payload: Record<string, unknown>) => {
                call.op = "update";
                call.payload = payload;
                return builder;
            },
            insert: (rows: Record<string, unknown>[]) => {
                call.op = "insert";
                call.rows = rows;
                return builder;
            },
            eq: (col: string, v: unknown) => (call.filters.push(["eq", col, v]), builder),
            in: (col: string, v: unknown) => (call.filters.push(["in", col, v]), builder),
            not: (col: string, op: string, v: unknown) => (call.filters.push([`not.${op}`, col, v]), builder),
            overlaps: (col: string, v: unknown) => (call.filters.push(["overlaps", col, v]), builder),
            gte: (col: string, v: unknown) => (call.filters.push(["gte", col, v]), builder),
            is: (col: string, v: unknown) => (call.filters.push(["is", col, v]), builder),
            contains: (col: string, v: unknown) => (call.filters.push(["contains", col, v]), builder),
            or: (v: string) => (call.filters.push(["or", "", v]), builder),
            order: () => builder,
            range: (from: number, to: number) => {
                page = [from, to];
                return builder;
            },
            then: (resolve: (r: { data: unknown; error: null }) => void) => {
                if (call.op === "select" && table === "prime_shipments") {
                    // A later page belongs to the read before it.
                    if (page[0] === 0) shipmentSelects += 1;
                    const rows = [tracked, closed, refusedCancels, takenIn, delivered, returning][shipmentSelects - 1] ?? [];
                    return resolve({ data: rows.slice(page[0], page[1] + 1), error: null });
                }
                if (call.op === "update" && table === "orders")
                    return resolve({ data: Array.from({ length: orderUpdateRows }, () => ({ id: "o" })), error: null });
                return resolve({ data: null, error: null });
            },
        };
        return builder;
    };
    return { db: { from } as unknown as Parameters<typeof syncPrimeTenant>[0], calls };
}

const client = (infos: PrimeShipmentInfo[], history: PrimeCaseMovement[] = []) =>
    ({ shipmentsInfo: vi.fn().mockResolvedValue(infos), caseHistory: vi.fn().mockResolvedValue(history) }) as unknown as PrimeClient;

const refused = (status: string, reasons: string[] = ["delivery_prime_cancel_by_hand"]) => ({
    id: "ps9",
    case_id: 52176699,
    shipment_status: "ONWAY",
    orders: { id: "order-9", status, version: 4, attention_reasons: reasons },
});

const row = (over: Partial<{ shipment_status: string; step_code: string; attention_reasons: string[] | null; checked_at: string | null }> = {}) => ({
    id: "ps1",
    case_id: 52176640,
    shipment_status: over.shipment_status ?? "ONWAY",
    step_code: over.step_code ?? "ONWAY",
    checked_at: over.checked_at === undefined ? new Date(Date.now() - 15 * 60_000).toISOString() : over.checked_at,
    orders: {
        id: "order-1",
        order_id: "4261103016",
        customer_name: "مريم سعد",
        city: "البصرة",
        status: "in_transit",
        version: 7,
        is_return: false,
        attention_reasons: over.attention_reasons ?? null,
    },
});

const steps = new Map([["DLEIVERD", "شحنات سلمت بنجاح"], ["RTN_WITHAGENT", "تعذر التوصيل"]]);

const updatesOf = (calls: Call[], table: string) => calls.filter((c) => c.op === "update" && c.table === table);
const noticesOf = (calls: Call[]) => calls.filter((c) => c.op === "insert" && c.table === "notifications").flatMap((c) => c.rows ?? []);

describe("syncPrimeTenant", () => {
    it("delivers the order, pinned to the version it read, then stores Prime's status and amount", async () => {
        const { db, calls } = fakeDb([row({ attention_reasons: ["delivery_returning"] })]);
        const outcome = await syncPrimeTenant(
            db,
            client([{ caseid: 52176640, shipmentStatus: "DELIVERED", stepCode: "DLEIVERD", shipmentCharge: 6000, receiptAmtIqd: 55000 }]),
            "t1",
            steps,
        );

        expect(outcome).toEqual({ checked: 1, delivered: 1, flagged: 0, conflicts: 0, cleared: 0, cancelsSettled: 0, takenInMoved: 0, deliveryReversed: 0 });
        const [orderUpdate] = updatesOf(calls, "orders");
        expect(orderUpdate.payload).toMatchObject({
            status: "delivered",
            last_status_changed_by_name: "Prime",
            needs_attention: false,
            attention_reasons: [],
        });
        // The database stamps the sale day (orders_stamp_delivered_at).
        expect(orderUpdate.payload).not.toHaveProperty("delivered_at");
        expect(orderUpdate.filters).toEqual(expect.arrayContaining([["eq", "tenant_id", "t1"], ["eq", "id", "order-1"], ["eq", "version", 7]]));
        const shipmentUpdates = updatesOf(calls, "prime_shipments");
        expect(shipmentUpdates[0].payload).toMatchObject({
            shipment_status: "DELIVERED",
            step_name: "شحنات سلمت بنجاح",
            shipment_charge: 6000,
            receipt_amount_iqd: 55000,
        });
        expect(shipmentUpdates[1].payload).toHaveProperty("checked_at");
    });

    it("a return is flagged, never rejected: the returns desk does that when the parcel is scanned", async () => {
        const { db, calls } = fakeDb([row({ attention_reasons: ["cod_risk_new_customer"] })]);
        const outcome = await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RTN_WITHAGENT" }]), "t1", steps);

        expect(outcome.flagged).toBe(1);
        const [orderUpdate] = updatesOf(calls, "orders");
        expect(orderUpdate.payload).toEqual({ needs_attention: true, attention_reasons: ["cod_risk_new_customer", "delivery_returning"] });
        expect(orderUpdate.payload).not.toHaveProperty("status");
    });

    it("delivers a refund Prime closed in part, and flags a sale delivered in part", async () => {
        const answer = [{ caseid: 52176640, shipmentStatus: "PART_DELIVERED", stepCode: "PART_SUCC", receiptAmtIqd: -29_750 }];
        const base = row();
        const refund = { ...base, orders: { ...base.orders, is_return: true, price: -34_750, delivery_fee: 5_000, payment_status: "cod" } };
        const done = fakeDb([refund]);
        expect(await syncPrimeTenant(done.db, client(answer), "t1", steps)).toMatchObject({ delivered: 1, flagged: 0 });
        expect(updatesOf(done.calls, "orders")[0].payload).toMatchObject({ status: "refund_delivered", last_status_changed_by_name: "Prime" });

        const sale = { ...base, orders: { ...base.orders, price: 40_000, delivery_fee: 0, payment_status: "cod" } };
        const flagged = fakeDb([sale]);
        expect(await syncPrimeTenant(flagged.db, client([{ ...answer[0], receiptAmtIqd: 20_000 }]), "t1", steps)).toMatchObject({ delivered: 0, flagged: 1 });
        expect(updatesOf(flagged.calls, "orders")[0].payload).toEqual({ needs_attention: true, attention_reasons: ["delivery_partial_delivery"] });
    });

    it("leaves an order alone when Prime has nothing new to say about it", async () => {
        const { db, calls } = fakeDb([row({ shipment_status: "PART_DELIVERED", step_code: "PART_SUCC" })]);
        await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: "PART_DELIVERED", stepCode: "PART_SUCC", receiptAmtIqd: 40_000 }]), "t1", steps);
        expect(updatesOf(calls, "orders")).toEqual([]);
    });

    it("reads a line without its status as no news, and keeps what it knew", async () => {
        const { db, calls } = fakeDb([row()], 1, [], [], [row({ shipment_status: "RTN" })]);
        await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: null, stepCode: null }]), "t1", steps);
        expect(updatesOf(calls, "orders")).toEqual([]);
        expect(updatesOf(calls, "prime_shipments").filter((c) => c.payload && "shipment_status" in c.payload)).toEqual([]);
    });

    it("marks what Prime delivered to be announced, and writes no line itself", async () => {
        const { db, calls } = fakeDb([row()]);
        await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: "DELIVERED", stepCode: "DLEIVERD" }]), "t1", steps);

        expect(updatesOf(calls, "prime_shipments")[0].payload).toMatchObject({ shipment_status: "DELIVERED", delivery_unannounced: true });
        expect(noticesOf(calls)).toEqual([]);
    });

    it("a parcel that only moved along the way is not marked to be announced", async () => {
        const { db, calls } = fakeDb([row({ step_code: "READYTOPICKUP" })]);
        await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: "ONWAY", stepCode: "ONWAY" }]), "t1", steps);

        expect(updatesOf(calls, "prime_shipments")[0].payload).not.toHaveProperty("delivery_unannounced");
    });

    it("a parcel coming back is its own notice, about its order", async () => {
        const { db, calls } = fakeDb([row()]);
        await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RTN_WITHAGENT" }]), "t1", steps);

        expect(noticesOf(calls)).toEqual([
            expect.objectContaining({
                type: "prime.returning",
                priority: "high",
                entity_id: "order-1",
                entity_label: "#4261103016",
                payload: { customer: "مريم سعد", city: "البصرة" },
            }),
        ]);
    });

    it("a move along the way, or a read a person beat, tells no one", async () => {
        const moved = fakeDb([row({ step_code: "READYTOPICKUP" })]);
        await syncPrimeTenant(moved.db, client([{ caseid: 52176640, shipmentStatus: "ONWAY", stepCode: "ONWAY" }]), "t1", steps);
        expect(noticesOf(moved.calls)).toEqual([]);

        const beaten = fakeDb([row()], 0);
        await syncPrimeTenant(beaten.db, client([{ caseid: 52176640, shipmentStatus: "DELIVERED", stepCode: "DLEIVERD" }]), "t1", steps);
        expect(noticesOf(beaten.calls)).toEqual([]);
    });

    it("keeps the amount we sent when Prime reports none", async () => {
        const { db, calls } = fakeDb([row({ step_code: "READYTOPICKUP" })]);
        await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: "ONWAY", stepCode: "ONWAY" }]), "t1", steps);
        expect(updatesOf(calls, "prime_shipments")[0].payload).not.toHaveProperty("receipt_amount_iqd");
    });

    it("when a person changed the order meanwhile, Prime's status is not stored, so the next run tries again", async () => {
        const { db, calls } = fakeDb([row()], 0);
        const outcome = await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: "DELIVERED", stepCode: "DLEIVERD" }]), "t1", steps);

        expect(outcome).toMatchObject({ delivered: 0, conflicts: 1 });
        const shipmentUpdates = updatesOf(calls, "prime_shipments");
        expect(shipmentUpdates).toHaveLength(1);
        expect(shipmentUpdates[0].payload).toEqual({ checked_at: expect.any(String) });
    });

    it("a new step with the same status only updates the shipment; the order is not touched", async () => {
        const { db, calls } = fakeDb([row({ step_code: "READYTOPICKUP" })]);
        await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: "ONWAY", stepCode: "ONWAY" }]), "t1", steps);

        expect(updatesOf(calls, "orders")).toHaveLength(0);
        expect(updatesOf(calls, "prime_shipments")[0].payload).toMatchObject({ shipment_status: "ONWAY", step_code: "ONWAY", step_name: "ONWAY" });
    });

    it.each(["delivery_returning", "delivery_attempt_failed"])("a parcel on the road again drops %s, keeping other flags", async (reason) => {
        const { db, calls } = fakeDb([row({ shipment_status: "CNCL", step_code: "OLD", attention_reasons: [reason, "cod_risk_new_customer"] })]);
        const read = client([{ caseid: 52176640, shipmentStatus: "ONWAY", stepCode: "TRY_AGAIN" }]);
        await syncPrimeTenant(db, read, "t1", steps);
        expect(updatesOf(calls, "orders").map((u) => u.payload)).toEqual([{ needs_attention: true, attention_reasons: ["cod_risk_new_customer"] }]);
    });

    it("a status Prime never used before drops nothing", async () => {
        const { db, calls } = fakeDb([row({ shipment_status: "CNCL", step_code: "OLD", attention_reasons: ["delivery_returning"] })]);
        await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: "SOMETHING_NEW", stepCode: "X" }]), "t1", steps);
        expect(updatesOf(calls, "orders")).toHaveLength(0);
    });

    it("reads only this tenant's open orders", async () => {
        const { db, calls } = fakeDb([]);
        await syncPrimeTenant(db, client([]), "t1", steps);
        const [select] = calls;
        expect(select.filters).toEqual(expect.arrayContaining([
            ["eq", "tenant_id", "t1"],
            ["eq", "orders.tenant_id", "t1"],
            ["in", "orders.status", ["confirmed", "in_transit"]],
        ]));
    });

    it("drops its own flag once a person closed the order (the returns desk scanned the parcel in), keeping other flags", async () => {
        const closed = {
            id: "ps2",
            orders: { id: "order-2", status: "rejected", version: 3, attention_reasons: ["delivery_returning", "cod_risk_new_customer"] },
        };
        const { db, calls } = fakeDb([], 1, [closed]);
        const outcome = await syncPrimeTenant(db, client([]), "t1", steps);

        expect(outcome.cleared).toBe(1);
        const settleSelect = calls.filter((c) => c.op === "select" && c.table === "prime_shipments")[1];
        expect(settleSelect.filters).toEqual(expect.arrayContaining([
            ["not.in", "orders.status", "(confirmed,in_transit)"],
            ["overlaps", "orders.attention_reasons", expect.arrayContaining(["delivery_returning"])],
        ]));
        const [orderUpdate] = updatesOf(calls, "orders");
        expect(orderUpdate.payload).toEqual({ needs_attention: true, attention_reasons: ["cod_risk_new_customer"] });
        expect(orderUpdate.filters).toEqual(expect.arrayContaining([["eq", "id", "order-2"], ["eq", "version", 3]]));
    });

    it("a closed order also drops a refused-edit flag, which no longer matters", async () => {
        const closed = { id: "ps2", orders: { id: "order-2", status: "delivered", version: 3, attention_reasons: ["delivery_prime_edit_refused"] } };
        const { db, calls } = fakeDb([], 1, [closed]);
        await syncPrimeTenant(db, client([]), "t1", steps);
        expect(updatesOf(calls, "orders")[0].payload).toEqual({ needs_attention: false, attention_reasons: [] });
    });

    it("keeps 'cancel with Prime by hand' while Prime still delivers the parcel", async () => {
        const { db, calls } = fakeDb([], 1, [], [refused("cancelled")]);
        const outcome = await syncPrimeTenant(db, client([{ caseid: 52176699, shipmentStatus: "ONWAY", stepCode: "ONWAY" }]), "t1", steps);
        expect(outcome.cancelsSettled).toBe(0);
        expect(updatesOf(calls, "orders")).toHaveLength(0);
        const refusedSelect = calls.filter((c) => c.op === "select" && c.table === "prime_shipments")[2];
        expect(refusedSelect.filters).toEqual(expect.arrayContaining([
            ["eq", "tenant_id", "t1"],
            ["not.is", "cancel_refused_at", null],
            ["contains", "orders.attention_reasons", ["delivery_prime_cancel_by_hand"]],
        ]));
    });

    it("drops 'cancel with Prime by hand' once Prime brings the parcel back, and stores Prime's status", async () => {
        const { db, calls } = fakeDb([], 1, [], [refused("cancelled", ["delivery_prime_cancel_by_hand", "cod_risk_new_customer"])]);
        const outcome = await syncPrimeTenant(
            db,
            client([{ caseid: 52176699, shipmentStatus: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RTN_WITHAGENT" }]),
            "t1",
            steps,
        );
        expect(outcome.cancelsSettled).toBe(1);
        const [orderUpdate] = updatesOf(calls, "orders");
        expect(orderUpdate.payload).toEqual({ needs_attention: true, attention_reasons: ["cod_risk_new_customer"] });
        expect(orderUpdate.filters).toEqual(expect.arrayContaining([["eq", "id", "order-9"], ["eq", "version", 4]]));
        expect(updatesOf(calls, "prime_shipments").at(-1)?.payload).toMatchObject({ shipment_status: "FAILED_DELIVER_RETURNED_TO_SENDER", step_name: "تعذر التوصيل" });
    });

    it("a cancelled order Prime delivered anyway is flagged as a wrong status, never moved", async () => {
        const { db, calls } = fakeDb([], 1, [], [refused("cancelled")]);
        await syncPrimeTenant(db, client([{ caseid: 52176699, shipmentStatus: "DELIVERED", stepCode: "DLEIVERD" }]), "t1", steps);
        const [orderUpdate] = updatesOf(calls, "orders");
        expect(orderUpdate.payload).toEqual({ needs_attention: true, attention_reasons: ["delivery_wrong_status"] });
        expect(orderUpdate.payload).not.toHaveProperty("status");
    });

    it("a reopened order drops 'cancel with Prime by hand' without asking Prime", async () => {
        const { db, calls } = fakeDb([], 1, [], [refused("in_transit")]);
        const prime = client([]);
        const outcome = await syncPrimeTenant(db, prime, "t1", steps);
        expect(outcome.cancelsSettled).toBe(1);
        expect(prime.shipmentsInfo).not.toHaveBeenCalled();
        expect(updatesOf(calls, "orders")[0].payload).toEqual({ needs_attention: false, attention_reasons: [] });
        // The old refusal goes too, or cancelling the order again would never reach Prime.
        expect(updatesOf(calls, "prime_shipments")[0].payload).toEqual({ cancel_refused_at: null, push_error: null });
    });

    it("an order moved back to new keeps 'cancel with Prime by hand' while Prime still has the parcel", async () => {
        const { db, calls } = fakeDb([], 1, [], [refused("new")]);
        const prime = client([{ caseid: 52176699, shipmentStatus: "ONWAY", stepCode: "ONWAY" }]);
        expect((await syncPrimeTenant(db, prime, "t1", steps)).cancelsSettled).toBe(0);
        expect(prime.shipmentsInfo).toHaveBeenCalledWith([52176699]);
        expect(updatesOf(calls, "orders")).toEqual([]);
    });
});

describe("refunds and replacements", () => {
    const SENT = "2026-10-12T10:00:00.000Z";
    const trip = (order: Record<string, unknown>, shipment: Record<string, unknown> = {}) => {
        const base = row();
        return {
            ...base,
            sent_at: SENT,
            ...shipment,
            orders: { ...base.orders, price: -40_000, delivery_fee: 5_000, payment_status: "cod", is_replacement: false, ...order },
        };
    };
    const refund = (shipment = {}, over = {}) => trip({ is_return: true, ...over }, shipment);
    const swap = (shipment = {}, over = {}) => trip({ is_replacement: true, price: 5_000, ...over }, shipment);
    const partly = (receiptAmtIqd?: number, shipmentStatus = "PART_DELIVERED") => client([{ caseid: 52176640, shipmentStatus, stepCode: "PART_SUCC", receiptAmtIqd }]);

    it.each(["PART_DELIVERED", "DELIVERED_CHANGE_PRICE"])("%s at the expected amount closes a refund", async (status) => {
        const { db, calls } = fakeDb([refund()]);
        const outcome = await syncPrimeTenant(db, partly(-35_000, status), "t1", steps);
        expect(outcome).toMatchObject({ delivered: 1, flagged: 0 });
        const [update] = updatesOf(calls, "orders");
        const [shipment] = updatesOf(calls, "prime_shipments");
        expect(update.payload).toMatchObject({ status: "refund_delivered", last_status_changed_by_name: "Prime" });
        expect(shipment.payload).toMatchObject({ delivery_unannounced: true });
        expect(noticesOf(calls)).toEqual([]);
    });

    it("closes a refund Prime still carries as the 1 IQD placeholder, and a replacement as delivered", async () => {
        const first = fakeDb([refund()]);
        await syncPrimeTenant(first.db, partly(1), "t1", steps);
        expect(updatesOf(first.calls, "orders")[0].payload).toMatchObject({ status: "refund_delivered" });

        const second = fakeDb([swap()]);
        await syncPrimeTenant(second.db, partly(10_000), "t1", steps);
        const payload = updatesOf(second.calls, "orders")[0].payload;
        expect(payload).toMatchObject({ status: "delivered" });
        expect(payload).not.toHaveProperty("refund_paid_at");
    });

    it.each([["another amount", -30_000], ["no amount", undefined]])("%s keeps the flag for a person", async (_name, amount) => {
        const { db, calls } = fakeDb([refund()]);
        expect(await syncPrimeTenant(db, partly(amount), "t1", steps)).toMatchObject({ delivered: 0, flagged: 1 });
        expect(updatesOf(calls, "orders")[0].payload).toEqual({ needs_attention: true, attention_reasons: ["delivery_partial_delivery"] });
    });

    it("a normal sale delivered in part keeps the flag, even at the full amount", async () => {
        const { db, calls } = fakeDb([trip({ price: 30_000 })]);
        expect(await syncPrimeTenant(db, partly(35_000), "t1", steps)).toMatchObject({ delivered: 0, flagged: 1 });
        expect(updatesOf(calls, "orders")[0].payload).not.toHaveProperty("status");
    });
});

describe("which parcels are read", () => {
    it("an open order's parcel whatever its age; only closed orders' parcels have the 60 day limit", async () => {
        const { db, calls } = fakeDb([]);
        await syncPrimeTenant(db, client([]), "t1", steps);
        const selects = calls.filter((c) => c.table === "prime_shipments" && c.op === "select");
        expect(selects.map((c) => c.filters.some(([op, col]) => op === "gte" && col === "sent_at"))).toEqual([false, false, false, true, true, true]);
    });

    it("every open parcel past the 1,000 rows one answer holds", async () => {
        const many = Array.from({ length: 1_001 }, (_, i) => ({ ...row(), id: `ps${i}`, case_id: i + 1 }));
        const read = client([]);
        await syncPrimeTenant(fakeDb(many).db, read, "t1", steps);
        const asked = vi.mocked(read.shipmentsInfo).mock.calls.flatMap(([ids]) => ids);
        expect(asked).toHaveLength(1_001);
        expect(asked).toContain(1_001);
    });
});

describe("what CNCL tells the store", () => {
    const cncl = (stepCode: string) => client([{ caseid: 52176640, shipmentStatus: "CNCL", stepCode }]);

    it.each([
        ["RTN_WITHAGENT", "delivery_attempt_failed", { type: "prime.returning", priority: "normal", payload: { customer: "مريم سعد", city: "البصرة", attempt_failed: true } }],
        ["RTN_INSTORE", "delivery_returning", { type: "prime.returning", priority: "high", payload: { customer: "مريم سعد", city: "البصرة" } }],
        ["DRAFT", "delivery_courier_cancelled", { type: "prime.cancelled", priority: "high" }],
    ])("at step %s: %s", async (step, reason, notice) => {
        const { db, calls } = fakeDb([row()]);
        await syncPrimeTenant(db, cncl(step), "t1", steps);
        expect(updatesOf(calls, "orders")[0].payload).toEqual({ needs_attention: true, attention_reasons: [reason] });
        expect(noticesOf(calls)).toEqual([expect.objectContaining(notice)]);
    });

    it("a failed attempt that then goes back to the warehouse is told as coming back", async () => {
        const { db, calls } = fakeDb([row({ shipment_status: "CNCL", step_code: "RTN_WITHAGENT", attention_reasons: ["delivery_attempt_failed"] })]);
        await syncPrimeTenant(db, cncl("RTN_INSTORE"), "t1", steps);
        expect(updatesOf(calls, "orders")[0].payload).toEqual({ needs_attention: true, attention_reasons: ["delivery_returning"] });
    });

    it("Prime renaming a return it already told us about is not told twice", async () => {
        const { db, calls } = fakeDb([row({ shipment_status: "CNCL", step_code: "RTN_INSTORE", attention_reasons: ["delivery_returning"] })]);
        await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RTN_WITH_PICKUPAGENT" }]), "t1", steps);
        expect(updatesOf(calls, "orders")).toEqual([]);
        expect(noticesOf(calls)).toEqual([]);
        expect(updatesOf(calls, "prime_shipments")[0].payload).toMatchObject({ shipment_status: "FAILED_DELIVER_RETURNED_TO_SENDER" });
    });
});

describe("trips Prime finished without a plain DELIVERED (audit OR-2)", () => {
    const trip = (order: Record<string, unknown>, shipment: Partial<{ shipment_status: string; step_code: string }> = {}) => {
        const base = row(shipment);
        return { ...base, orders: { ...base.orders, price: 36_000, delivery_fee: 5_000, payment_status: "cod", is_replacement: false, ...order } };
    };
    const history: PrimeCaseMovement[] = [
        { stepCode: "ONWAY", enteredAt: "2026-11-03 10:00:00", status: "ONWAY" },
        { stepCode: "PARTLY", enteredAt: "2026-11-04 18:30:00", status: "PART_DELIVERED" },
        { stepCode: "CASH_IN", enteredAt: "2026-11-06 09:00:00", status: "PART_DELIVERED" },
    ];
    const partly = { caseid: 52176640, shipmentStatus: "PART_DELIVERED", stepCode: "PARTLY", receiptAmtIqd: 1 };
    const FINISHED = "2026-11-04T15:30:00.000Z";

    it("closes a refund trip as refunded on Prime's finish day", async () => {
        const { db, calls } = fakeDb([trip({ is_return: true, price: -30_000 })]);
        const outcome = await syncPrimeTenant(db, client([partly], history), "t1", steps);

        expect(outcome).toMatchObject({ delivered: 1, flagged: 0 });
        expect(updatesOf(calls, "orders")[0].payload).toMatchObject({ status: "refund_delivered", refund_paid_at: FINISHED });
    });

    it("closes a replacement trip as delivered on Prime's finish day", async () => {
        const { db, calls } = fakeDb([trip({ is_replacement: true, price: 0 })]);
        await syncPrimeTenant(db, client([{ ...partly, receiptAmtIqd: 5_000 }], history), "t1", steps);
        expect(updatesOf(calls, "orders")[0].payload).toMatchObject({ status: "delivered", delivered_at: FINISHED });
    });

    it("counts a sale read after an outage, or just found, on the day Prime delivered it", async () => {
        const done: PrimeCaseMovement[] = [{ stepCode: "DLEIVERD", enteredAt: "2026-11-04 18:30:00", status: "DELIVERED" }];
        for (const checked_at of [new Date(Date.now() - 5 * 3_600_000).toISOString(), null]) {
            const { db, calls } = fakeDb([{ ...trip({}), checked_at }]);
            await syncPrimeTenant(db, client([{ ...partly, shipmentStatus: "DELIVERED", stepCode: "DLEIVERD", receiptAmtIqd: 41_000 }], done), "t1", steps);
            expect(updatesOf(calls, "orders")[0].payload).toMatchObject({ status: "delivered", delivered_at: FINISHED });
        }
    });

    it("keeps a sale's partial delivery for a person", async () => {
        const { db, calls } = fakeDb([trip({})]);
        const outcome = await syncPrimeTenant(db, client([partly], history), "t1", steps);
        expect(outcome).toMatchObject({ delivered: 0, flagged: 1 });
        expect(updatesOf(calls, "orders")[0].payload).toEqual({ needs_attention: true, attention_reasons: ["delivery_partial_delivery"] });
    });

    it.each([
        ["collected what we expect", 41_000, "delivered"],
        ["collected another amount", 30_000, undefined],
    ])("a 'new price' delivery that %s", async (_, receiptAmtIqd, status) => {
        const { db, calls } = fakeDb([trip({})]);
        await syncPrimeTenant(db, client([{ caseid: 52176640, shipmentStatus: "DELIVERED_CHANGE_PRICE", stepCode: "D", receiptAmtIqd }]), "t1", steps);
        expect(updatesOf(calls, "orders")[0].payload?.status).toBe(status);
    });

    it("closes the trip even when Prime's history cannot be read", async () => {
        const { db, calls } = fakeDb([trip({ is_return: true, price: -30_000 })]);
        const prime = client([partly]);
        vi.mocked(prime.caseHistory).mockRejectedValue(new Error("offline"));
        await syncPrimeTenant(db, prime, "t1", steps);
        expect(updatesOf(calls, "orders")[0].payload).toMatchObject({ status: "refund_delivered" });
        expect(updatesOf(calls, "orders")[0].payload).not.toHaveProperty("refund_paid_at");
    });

    // The rows recorded before this rule are closed only by a person.
    it.each([
        ["the 15-minute read", (db: Parameters<typeof syncPrimeTenant>[0], prime: PrimeClient) => syncPrimeTenant(db, prime, "t1", steps)],
        ["Prime's webhook", (db: Parameters<typeof syncPrimeTenant>[0], prime: PrimeClient) => syncPrimeCases(db, prime, "t1", [52176640], steps)],
    ])("%s never closes an order whose Prime status was already recorded, even on a new step", async (_, read) => {
        for (const [order, status, receiptAmtIqd] of [
            [{ is_return: true, price: -30_000 }, "PART_DELIVERED", 1],
            [{}, "DELIVERED_CHANGE_PRICE", 41_000],
        ] as const) {
            const { db, calls } = fakeDb([trip(order, { shipment_status: status, step_code: "PARTLY" })]);
            await read(db, client([{ caseid: 52176640, shipmentStatus: status, stepCode: "CASH_IN", receiptAmtIqd }], history));
            expect(updatesOf(calls, "orders")).toEqual([]);
        }
    });
});

describe("returns the desk already took in", () => {
    const takenIn = (step: string | null = "RTN_WITH_PICKUPAGENT") => ({
        id: "ps5",
        case_id: 52170001,
        shipment_status: "FAILED_DELIVER_RETURNED_TO_SENDER",
        step_code: step,
        orders: { status: "rejected" },
    });
    const handedBack = { caseid: 52170001, shipmentStatus: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RETURNED_TO_CUSTOMER" };

    it("keeps reading Prime's step until Prime hands the parcel back, and never touches the order", async () => {
        const { db, calls } = fakeDb([], 1, [], [], [takenIn()]);
        const outcome = await syncPrimeTenant(db, client([handedBack]), "t1", new Map([["RETURNED_TO_CUSTOMER", "راجع للتاجر"]]));

        expect(outcome.takenInMoved).toBe(1);
        expect(updatesOf(calls, "orders")).toEqual([]);
        const [stepUpdate, checked] = updatesOf(calls, "prime_shipments");
        expect(stepUpdate.payload).toMatchObject({ step_code: "RETURNED_TO_CUSTOMER", step_name: "راجع للتاجر" });
        expect(stepUpdate.filters).toEqual(expect.arrayContaining([["eq", "tenant_id", "t1"], ["eq", "id", "ps5"]]));
        expect(checked.payload).toHaveProperty("checked_at");
        const select = calls.filter((c) => c.table === "prime_shipments" && c.op === "select")[3];
        expect(select.filters).toEqual(
            expect.arrayContaining([
                ["eq", "tenant_id", "t1"],
                ["eq", "orders.status", "rejected"],
                ["is", "cancelled_at", null],
                ["or", "", "step_code.is.null,step_code.not.in.(RETURNED_TO_CUSTOMER,RTNARCHV)"],
            ]),
        );
    });

    it("writes nothing when Prime's step did not move", async () => {
        const { db, calls } = fakeDb([], 1, [], [], [takenIn()]);
        const outcome = await syncPrimeTenant(db, client([{ ...handedBack, stepCode: "RTN_WITH_PICKUPAGENT" }]), "t1", steps);

        expect(outcome.takenInMoved).toBe(0);
        expect(updatesOf(calls, "prime_shipments").map((c) => Object.keys(c.payload ?? {}))).toEqual([["checked_at"]]);
    });

    it("Prime's webhook reads the named case too", async () => {
        const { db } = fakeDb([], 1, [takenIn()]);
        const read = client([handedBack]);
        await syncPrimeCases(db, read, "t1", [52170001], steps);
        expect(read.shipmentsInfo).toHaveBeenCalledWith([52170001]);
    });
});

describe("syncPrimeCases", () => {
    it("reads only the cases Prime named, with the same open-orders rule", async () => {
        const { db, calls } = fakeDb([row()]);
        const read = client([{ caseid: 52176640, shipmentStatus: "DELIVERED", stepCode: "DLEIVERD" }]);
        const counts = await syncPrimeCases(db, read, "t1", [52176640], steps);

        expect(counts).toEqual({ checked: 1, delivered: 1, flagged: 0, conflicts: 0 });
        expect(read.shipmentsInfo).toHaveBeenCalledWith([52176640]);
        const [select] = calls.filter((c) => c.table === "prime_shipments" && c.op === "select");
        expect(select.filters).toEqual(
            expect.arrayContaining([["eq", "tenant_id", "t1"], ["in", "orders.status", ["confirmed", "in_transit"]], ["in", "case_id", [52176640]]]),
        );
    });

    it("asks Prime nothing when no case is named", async () => {
        const { db, calls } = fakeDb([row()]);
        const read = client([]);
        expect(await syncPrimeCases(db, read, "t1", [], steps)).toEqual({ checked: 0, delivered: 0, flagged: 0, conflicts: 0 });
        expect(read.shipmentsInfo).not.toHaveBeenCalled();
        expect(calls).toEqual([]);
    });
});

describe("announcePrimeDeliveries", () => {
    const waiting = (id: string, orderNumber: string, city: string | null) => ({
        id,
        orders: { id: `order-${id}`, order_id: orderNumber, customer_name: `Customer ${id}`, city },
    });

    it("writes one line for everything delivered since the last one, then clears it", async () => {
        const { db, calls } = fakeDb([waiting("ps1", "4261103016", "البصرة"), waiting("ps2", "4261103017", "البصرة")]);
        expect(await announcePrimeDeliveries(db, "t1", "batch-1")).toBe(2);

        expect(noticesOf(calls)).toEqual([
            expect.objectContaining({
                tenant_id: "t1",
                type: "prime.delivered",
                entity_id: null,
                payload: { count: 2, city: "البصرة", customer: null },
                group_key: "prime.delivered:batch-1",
            }),
        ]);
        const [clear] = updatesOf(calls, "prime_shipments");
        expect(clear.payload).toEqual({ delivery_unannounced: false });
        expect(clear.filters).toEqual(expect.arrayContaining([["eq", "tenant_id", "t1"], ["in", "id", ["ps1", "ps2"]]]));
    });

    it("names the order when only one was delivered", async () => {
        const { db, calls } = fakeDb([waiting("ps1", "4261103016", "البصرة")]);
        await announcePrimeDeliveries(db, "t1", "batch-2");

        expect(noticesOf(calls)).toEqual([
            expect.objectContaining({ entity_type: "order", entity_id: "order-ps1", entity_label: "#4261103016", payload: { count: 1, city: "البصرة", customer: "Customer ps1" } }),
        ]);
    });

    it("writes nothing when nothing is waiting", async () => {
        const { db, calls } = fakeDb([]);
        expect(await announcePrimeDeliveries(db, "t1", "batch-3")).toBe(0);
        expect(noticesOf(calls)).toEqual([]);
        expect(updatesOf(calls, "prime_shipments")).toEqual([]);
    });
});

describe("delivered orders Prime has not paid for yet", () => {
    const sold = {
        id: "ps7",
        case_id: 52176700,
        shipment_status: "DELIVERED",
        step_code: "DLEIVERD",
        orders: { id: "order-7", order_id: "4261201001", customer_name: "علي", city: "بغداد", version: 3, attention_reasons: null },
    };

    it("one Prime turned into a return is flagged for a person and told once; the sale is not undone", async () => {
        const { db, calls } = fakeDb([], 1, [], [], [], [sold]);
        const outcome = await syncPrimeTenant(db, client([{ caseid: 52176700, shipmentStatus: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RTN_WITHAGENT" }]), "t1", steps);

        expect(outcome.deliveryReversed).toBe(1);
        const [orderUpdate] = updatesOf(calls, "orders");
        expect(orderUpdate.payload).toEqual({ needs_attention: true, attention_reasons: ["delivery_wrong_status"] });
        expect(orderUpdate.filters).toEqual(expect.arrayContaining([["eq", "tenant_id", "t1"], ["eq", "version", 3]]));
        expect(noticesOf(calls)).toEqual([expect.objectContaining({ type: "prime.returning", entity_id: "order-7" })]);
        expect(updatesOf(calls, "prime_shipments")[0].payload).toMatchObject({ shipment_status: "FAILED_DELIVER_RETURNED_TO_SENDER" });
    });

    it("a change that lost the race keeps the old status, so the next run tries again", async () => {
        const { db, calls } = fakeDb([], 0, [], [], [], [sold]);
        const outcome = await syncPrimeTenant(db, client([{ caseid: 52176700, shipmentStatus: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RTN_WITHAGENT" }]), "t1", steps);

        expect(outcome.deliveryReversed).toBe(0);
        expect(updatesOf(calls, "prime_shipments")).toEqual([]);
        expect(noticesOf(calls)).toEqual([]);
    });

    it("one marked delivered by hand catches up with Prime quietly", async () => {
        const { db, calls } = fakeDb([], 1, [], [], [], [{ ...sold, shipment_status: "ONWAY", step_code: "ONWAY" }]);
        const outcome = await syncPrimeTenant(db, client([{ caseid: 52176700, shipmentStatus: "DELIVERED", stepCode: "DLEIVERD" }]), "t1", steps);

        expect(outcome.deliveryReversed).toBe(0);
        expect(updatesOf(calls, "orders")).toEqual([]);
        expect(updatesOf(calls, "prime_shipments")[0].payload).toMatchObject({ shipment_status: "DELIVERED" });
    });

    it("a sale staff set to coming back is followed; delivered after all, it is flagged and never moved", async () => {
        const back = { ...sold, shipment_status: "ONWAY", step_code: "ONWAY" };
        const { db, calls } = fakeDb([], 1, [], [], [], [], [back]);
        await syncPrimeTenant(db, client([{ caseid: 52176700, shipmentStatus: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RTN_WITHAGENT" }]), "t1", steps);
        expect(updatesOf(calls, "orders")).toEqual([]);
        expect(updatesOf(calls, "prime_shipments")[0].payload).toMatchObject({ shipment_status: "FAILED_DELIVER_RETURNED_TO_SENDER" });

        const after = fakeDb([], 1, [], [], [], [], [back]);
        await syncPrimeTenant(after.db, client([{ caseid: 52176700, shipmentStatus: "DELIVERED", stepCode: "DLEIVERD" }]), "t1", steps);
        expect(updatesOf(after.calls, "orders").map((c) => c.payload)).toEqual([{ needs_attention: true, attention_reasons: ["delivery_wrong_status"] }]);
    });

    it("reads only orders not on a payment", async () => {
        const { db, calls } = fakeDb([], 1, [], [], [], [sold]);
        await syncPrimeTenant(db, client([]), "t1", steps);
        const read = calls.find((c) => c.filters.some(([op, col, v]) => op === "eq" && col === "orders.status" && v === "delivered"));
        expect(read?.filters).toContainEqual(["is", "payment_id", null]);
    });
});
