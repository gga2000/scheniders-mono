import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrimeClient, PrimePaymentReceipt } from "./client";
import type { PrimeStatement, PrimeStatementRow } from "./statement";
import { acceptPrimeFee, acceptPrimePrice, approvePrimePayment, isOwnPrimePayment, loadPrimeApprovals } from "./payment-check";

const statement = vi.hoisted(() => ({ current: null as PrimeStatement | null }));

vi.mock("@/lib/prime/statement-load", async (importOriginal) => {
    const actual = await importOriginal<typeof import("./statement-load")>();
    return { ...actual, matchPrimeCases: vi.fn(async () => statement.current) };
});

type Call = { table: string; op: "select" | "update" | "upsert"; payload?: unknown; filters: [string, string, unknown][] };

/** Records every query; selects answer from `answers` by table (a function answers each read anew), updates answer `updated` rows. */
function fakeDb(answers: Record<string, unknown> = {}, opts: { updated?: number; rpc?: { data: unknown; error: { code: string; message: string } | null } } = {}) {
    const calls: Call[] = [];
    const rpc = vi.fn(async () => opts.rpc ?? { data: { import_id: "imp-1", completed: 2 }, error: null });
    const from = (table: string) => {
        const call: Call = { table, op: "select", filters: [] };
        calls.push(call);
        const answer = () => {
            if (call.op === "update") return { data: Array.from({ length: opts.updated ?? 1 }, (_, i) => ({ id: `u${i}` })), error: null };
            if (call.op === "upsert") return { data: null, error: null };
            const data = answers[table];
            return { data: (typeof data === "function" ? data() : data) ?? null, error: null };
        };
        const builder = {
            select: () => builder,
            update: (payload: unknown) => ((call.op = "update"), (call.payload = payload), builder),
            upsert: (payload: unknown) => ((call.op = "upsert"), (call.payload = payload), builder),
            eq: (col: string, v: unknown) => (call.filters.push(["eq", col, v]), builder),
            in: (col: string, v: unknown) => (call.filters.push(["in", col, v]), builder),
            is: (col: string, v: unknown) => (call.filters.push(["is", col, v]), builder),
            maybeSingle: async () => answer(),
            then: (resolve: (r: unknown) => void) => resolve(answer()),
        };
        return builder;
    };
    return { db: { from, rpc } as unknown as Parameters<typeof approvePrimePayment>[0], calls, rpc };
}

const connection = { merchantLoginId: "aa10002000", shopId: 7, branchName: null };

const receipt = (id: number, amount: number): PrimePaymentReceipt => ({ id, transactionAmountIqd: amount, createdDateTime: "2026-11-03 18:00:00", confirmedReception: true });

const primeClient = (receipts: PrimePaymentReceipt[] = [receipt(88014, 61_000)]) =>
    ({
        paymentReceipts: vi.fn().mockResolvedValue(receipts),
        paymentCases: vi.fn().mockResolvedValue([{ caseid: 1 }, { caseid: 2 }, { caseid: 3 }]),
        caseHistory: vi.fn().mockResolvedValue([
            { stepCode: "ONWAY", enteredAt: "2026-11-01 09:00:00", status: "ONWAY" },
            { stepCode: "D", enteredAt: "2026-11-02 18:30:00", status: "DELIVERED_CHANGE_PRICE" },
        ]),
    }) as unknown as PrimeClient;

const row = (over: Partial<PrimeStatementRow> & { orderId?: string | null; status?: string; collect?: number; fee?: number }): PrimeStatementRow => {
    const { orderId = "o1", status = "delivered", collect = 36_000, fee = 5_000, ...rest } = over;
    return {
        caseId: 1,
        receipt: "4261103016",
        ours: orderId === null ? null : { orderId, orderNumber: "4261103016", customerName: "مريم", collect, fee, status, linked: true },
        primeCollect: 36_000,
        primeFee: 5_000,
        primeNet: 31_000,
        diff: 0,
        kind: "match",
        ...rest,
    };
};

const summaryOf = (rows: PrimeStatementRow[]) => ({
    parcels: rows.length,
    matched: rows.filter((r) => r.kind === "match").length,
    different: rows.filter((r) => r.kind === "different").length,
    unknown: rows.filter((r) => r.kind === "unknown").length,
    collect: 0,
    fees: 0,
    net: 0,
    diff: rows.reduce((sum, r) => sum + (r.diff ?? 0), 0),
});

const useRows = (rows: PrimeStatementRow[]) => {
    statement.current = { rows, summary: summaryOf(rows) };
};

beforeEach(() => {
    statement.current = null;
});

describe("loadPrimeApprovals", () => {
    it("counts an approval made here and a PDF of the same payment, the one made here first", async () => {
        const { db, calls } = fakeDb({
            delivery_imports: [
                { id: "imp-pdf", receipt_number: "88014", confirmed_at: "2026-11-03T10:00:00Z", created_at: "2026-11-03T10:00:00Z", processed_count: 3, source: null },
                { id: "imp-app", receipt_number: "88014", confirmed_at: "2026-11-04T09:00:00Z", created_at: "2026-11-04T09:00:00Z", processed_count: 7, source: "prime_api" },
                { id: "imp-old", receipt_number: "87960", confirmed_at: null, created_at: "2026-10-28T09:00:00Z", processed_count: null, source: null },
            ],
        });
        const approvals = await loadPrimeApprovals(db, "t1", [88014, 87960]);

        expect(approvals.get(88014)).toEqual({ at: "2026-11-04T09:00:00Z", source: "app", importId: "imp-app", closed: 7 });
        expect(approvals.get(87960)).toEqual({ at: "2026-10-28T09:00:00Z", source: "pdf", importId: "imp-old", closed: 0 });
        // Only this tenant's imports, and never a rolled-back one.
        expect(calls[0].filters).toEqual(
            expect.arrayContaining([
                ["eq", "tenant_id", "t1"],
                ["in", "status", ["confirmed", "completed"]],
            ]),
        );
    });
});

describe("approvePrimePayment", () => {
    it("closes the payment in one transaction with every parcel and how it matched", async () => {
        useRows([
            row({}),
            row({ caseId: 2, orderId: "o2", kind: "different", primeCollect: 30_000, primeNet: 25_000, diff: -6_000 }),
            row({ caseId: 3, orderId: null, kind: "unknown", diff: null }),
        ]);
        const { db, rpc, calls } = fakeDb({ delivery_imports: [], user_profiles: { display_name: "علي" } });

        const outcome = await approvePrimePayment(db, primeClient(), "t1", connection, 88014, "user-1");

        expect(outcome).toEqual({ kind: "approved", completed: 2, importId: "imp-1" });
        expect(rpc).toHaveBeenCalledWith("prime_approve_payment", {
            p_tenant_id: "t1",
            p_payment_id: 88014,
            p_user_id: "user-1",
            p_changed_by: "علي",
            p_amount: 61_000,
            p_paid_at: expect.any(String),
            p_rows: [
                { order_id: "o1", case_id: "1", collect: 36_000, fee: 5_000, net: 31_000, kind: "match", status: "delivered", diff: 0 },
                { order_id: "o2", case_id: "2", collect: 30_000, fee: 5_000, net: 25_000, kind: "different", status: "delivered", diff: -6_000 },
                { order_id: null, case_id: "3", collect: 36_000, fee: 5_000, net: 31_000, kind: "unknown", status: null, diff: null },
            ],
        });
        // The match is remembered for the list.
        expect(calls.find((c) => c.table === "prime_payment_checks")?.payload).toEqual(expect.objectContaining({ payment_id: 88014, matched: 1, different: 1, unknown: 1 }));
    });

    it("does nothing for a payment already closed, here or from the PDF", async () => {
        const { db, rpc } = fakeDb({ delivery_imports: [{ id: "imp-pdf", receipt_number: "88014", confirmed_at: "2026-11-03T10:00:00Z", created_at: null, processed_count: 5, source: null }] });
        const outcome = await approvePrimePayment(db, primeClient(), "t1", connection, 88014, "user-1");

        expect(outcome).toEqual({ kind: "already", approval: { at: "2026-11-03T10:00:00Z", source: "pdf", importId: "imp-pdf", closed: 5 } });
        expect(rpc).not.toHaveBeenCalled();
    });

    const APPROVED_HERE = [{ receipt_number: "88014", confirmed_at: "2026-11-03T10:00:00Z", created_at: null, source: "prime_api" }];

    it("approves again a payment approved here that still holds an open parcel (audit OR-2)", async () => {
        useRows([row({ status: "completed" }), row({ caseId: 2, orderId: "o2", status: "in_transit" })]);
        const { db, rpc } = fakeDb({ delivery_imports: APPROVED_HERE, user_profiles: { display_name: "علي" } }, { rpc: { data: { completed: 1, import_id: "imp-1" }, error: null } });
        expect(await approvePrimePayment(db, primeClient(), "t1", connection, 88014, "user-1")).toEqual({ kind: "approved", completed: 1, importId: "imp-1" });
        expect(rpc).toHaveBeenCalledTimes(1);
    });

    it("does nothing for a payment approved here with no parcel left open", async () => {
        useRows([row({ status: "completed" }), row({ kind: "different", status: "in_transit" })]);
        const { db, rpc } = fakeDb({ delivery_imports: APPROVED_HERE });
        expect(await approvePrimePayment(db, primeClient(), "t1", connection, 88014, "user-1")).toMatchObject({ kind: "already" });
        expect(rpc).not.toHaveBeenCalled();
    });

    it("sends the day Prime finished a parcel that closes straight from the road, and asks for no other", async () => {
        useRows([row({}), row({ caseId: 2, orderId: "o2", status: "in_transit" }), row({ caseId: 3, orderId: "o3", kind: "different", status: "in_transit" })]);
        const { db, rpc } = fakeDb({ delivery_imports: [] });
        const prime = primeClient();
        await approvePrimePayment(db, prime, "t1", connection, 88014, "user-1");
        const [, args] = rpc.mock.calls[0] as unknown as [string, { p_rows: { order_id: string; finished_at?: string }[] }];
        expect(args.p_rows.map((r) => [r.order_id, r.finished_at])).toEqual([["o1", undefined], ["o2", "2026-11-02T15:30:00.000Z"], ["o3", undefined]]);
        expect(prime.caseHistory).toHaveBeenCalledTimes(1);
    });

    it("answers a payment Prime no longer lists without touching anything", async () => {
        const { db, rpc } = fakeDb({ delivery_imports: [] });
        expect(await approvePrimePayment(db, primeClient([receipt(1, 10)]), "t1", connection, 88014, "user-1")).toEqual({ kind: "unknown_payment" });
        expect(rpc).not.toHaveBeenCalled();
    });

    it("reads a second administrator's simultaneous approval as already done", async () => {
        useRows([row({})]);
        let reads = 0;
        const later = [{ id: "imp-2", receipt_number: "88014", confirmed_at: "2026-11-04T09:00:00Z", created_at: null, processed_count: 1, source: "prime_api" }];
        const { db } = fakeDb(
            { delivery_imports: () => (++reads === 1 ? [] : later), user_profiles: { display_name: null } },
            { rpc: { data: null, error: { code: "23505", message: "duplicate key" } } },
        );

        expect(await approvePrimePayment(db, primeClient(), "t1", connection, 88014, "user-1")).toEqual({
            kind: "already",
            approval: { at: "2026-11-04T09:00:00Z", source: "app", importId: "imp-2", closed: 1 },
        });
    });
});

describe("acceptPrimePrice", () => {
    const order = (over: Record<string, unknown> = {}) => ({
        id: "o1",
        status: "delivered",
        items: [{ name: "عطر", price: 36_000, quantity: 1 }],
        price: 36_000,
        discount_amount: 0,
        delivery_fee: 0,
        payment_status: "cod",
        version: 4,
        attention_reasons: ["delivery_price_changed", "address_unclear"],
        delivery_note: null,
        ...over,
    });

    it("takes what Prime collected as the price, keeps a note and drops the new-price flag", async () => {
        useRows([row({ kind: "different", primeCollect: 30_000, primeNet: 25_000, diff: -6_000 })]);
        const { db, calls } = fakeDb({ orders: order() });

        expect(await acceptPrimePrice(db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "accepted", price: 30_000 });
        const update = calls.find((c) => c.table === "orders" && c.op === "update");
        expect(update?.payload).toEqual({
            price: 30_000,
            // The change is on record as a discount, so the next line edit keeps it (OR-8).
            discount_amount: 6_000,
            delivery_note: "Prime payment #88014: price 36000 → 30000",
            needs_attention: true,
            attention_reasons: ["address_unclear"],
        });
        // Only this tenant's order, and only the version that was read.
        expect(update?.filters).toEqual(expect.arrayContaining([["eq", "tenant_id", "t1"], ["eq", "id", "o1"], ["eq", "version", 4]]));
    });

    it("never asks Prime about a payment that is not the merchant's own", async () => {
        const { db, calls } = fakeDb({ orders: order() });
        const client = primeClient([receipt(1, 10)]);
        expect(await acceptPrimePrice(db, client, "t1", connection, 88014, "o1")).toEqual({ kind: "not_on_payment" });
        expect(await isOwnPrimePayment(client, connection, 88014)).toBe(false);
        expect(await isOwnPrimePayment(client, connection, 1)).toBe(true);
        expect(calls).toEqual([]);
    });

    it("keeps the delivery fee out of the price", async () => {
        useRows([row({ kind: "different", primeCollect: 35_000, collect: 41_000, diff: -6_000 })]);
        const { db, calls } = fakeDb({ orders: order({ delivery_fee: 5_000, delivery_note: "door 2", attention_reasons: [] }) });

        expect(await acceptPrimePrice(db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "accepted", price: 30_000 });
        expect(calls.find((c) => c.table === "orders" && c.op === "update")?.payload).toEqual({ price: 30_000, discount_amount: 6_000, delivery_note: "door 2 | Prime payment #88014: price 36000 → 30000" });
    });

    it("delivers an order that was only waiting for its new price, on Prime's finish day (audit OR-2)", async () => {
        useRows([row({ kind: "different", primeCollect: 30_000, status: "in_transit" })]);
        const { db, calls } = fakeDb({ orders: order({ status: "in_transit" }), prime_shipments: { case_id: 1 } });
        await acceptPrimePrice(db, primeClient(), "t1", connection, 88014, "o1");
        expect(calls.find((c) => c.table === "prime_shipments")?.filters).toEqual(
            expect.arrayContaining([["eq", "tenant_id", "t1"], ["eq", "order_id", "o1"], ["eq", "shipment_status", "DELIVERED_CHANGE_PRICE"]]),
        );
        expect(calls.find((c) => c.table === "orders" && c.op === "update")?.payload).toMatchObject({
            price: 30_000,
            status: "delivered",
            delivered_at: "2026-11-02T15:30:00.000Z",
            last_status_changed_by_name: "Prime",
            attention_reasons: ["address_unclear"],
        });
    });

    it("leaves an order still on the road there: only its price changes", async () => {
        useRows([row({ kind: "different", primeCollect: 30_000, status: "in_transit" })]);
        const { db, calls } = fakeDb({ orders: order({ status: "in_transit" }) });
        await acceptPrimePrice(db, primeClient(), "t1", connection, 88014, "o1");
        expect(calls.find((c) => c.table === "orders" && c.op === "update")?.payload).not.toHaveProperty("status");
    });

    it("reads a gift its sender pays for as already paid (audit OR-13)", async () => {
        useRows([row({ kind: "different", primeCollect: 30_000, collect: 0 })]);
        const { db } = fakeDb({ orders: order({ is_gift: true, payer: "sender" }) });
        expect(await acceptPrimePrice(db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "prepaid" });
    });

    it("never takes Prime's 1 IQD placeholder as the price of a refund or a cheaper replacement (M4-01)", async () => {
        useRows([row({ kind: "different", primeCollect: 1, collect: -44_750, diff: 1 })]);
        const refund = fakeDb({ orders: order({ price: -44_750, delivery_fee: 0, is_return: true }) });
        expect(await acceptPrimePrice(refund.db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "pays_customer" });
        expect(refund.calls.find((c) => c.table === "orders" && c.op === "update")).toBeUndefined();

        const cheaper = fakeDb({ orders: order({ price: -10_000, delivery_fee: 0, is_replacement: true }) });
        expect(await acceptPrimePrice(cheaper.db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "pays_customer" });
        expect(cheaper.calls.find((c) => c.table === "orders" && c.op === "update")).toBeUndefined();
    });

    it("refuses an order that is not on the payment, already matches, is prepaid, or just changed", async () => {
        useRows([row({ orderId: "other" })]);
        expect(await acceptPrimePrice(fakeDb({ orders: order() }).db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "not_on_payment" });

        useRows([row({})]);
        expect(await acceptPrimePrice(fakeDb({ orders: order() }).db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "same" });

        useRows([row({ kind: "different", primeCollect: 30_000 })]);
        expect(await acceptPrimePrice(fakeDb({ orders: order({ payment_status: "prepaid" }) }).db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "prepaid" });
        expect(await acceptPrimePrice(fakeDb({ orders: order() }, { updated: 0 }).db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "conflict" });
    });
});

describe("acceptPrimeFee", () => {
    it("takes the fee Prime charged as the parcel's fee, only over the fee it was compared with", async () => {
        useRows([row({ kind: "different", primeFee: 6_500, primeNet: 29_500, diff: -1_500 })]);
        const { db, calls } = fakeDb();

        expect(await acceptPrimeFee(db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "fee_accepted", fee: 6_500 });
        const update = calls.find((c) => c.op === "update");
        expect(update?.table).toBe("prime_shipments");
        expect(update?.payload).toEqual({ shipment_charge: 6_500 });
        expect(update?.filters).toEqual([
            ["eq", "tenant_id", "t1"],
            ["eq", "order_id", "o1"],
            ["eq", "case_id", 1],
            ["eq", "shipment_charge", 5_000],
        ]);
        // The list's remembered match is refreshed.
        expect(calls.some((c) => c.table === "prime_payment_checks" && c.op === "upsert")).toBe(true);
    });

    it("writes nothing for a fee that already matches, a parcel not on the payment or somebody else's payment", async () => {
        useRows([row({})]);
        const { db, calls } = fakeDb();
        expect(await acceptPrimeFee(db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "same" });
        expect(await acceptPrimeFee(db, primeClient(), "t1", connection, 88014, "o9")).toEqual({ kind: "not_on_payment" });
        expect(await acceptPrimeFee(db, primeClient([receipt(1, 10)]), "t1", connection, 88014, "o1")).toEqual({ kind: "not_on_payment" });
        expect(calls).toEqual([]);
    });

    it("says so when the parcel's fee moved meanwhile", async () => {
        useRows([row({ kind: "different", primeFee: 6_500 })]);
        const { db, calls } = fakeDb({}, { updated: 0 });
        expect(await acceptPrimeFee(db, primeClient(), "t1", connection, 88014, "o1")).toEqual({ kind: "conflict" });
        expect(calls.some((c) => c.op === "upsert")).toBe(false);
    });
});
