import { describe, expect, it } from "vitest";
import type { PrimeManifestCase } from "./client";
import type { PrimeStatementOurs } from "./statement";
import { matchPrimeCases, pickReceiptOrder, primeAmountAsExpected, receiptCollect } from "./statement-load";

type Row = Record<string, unknown>;

/** Only the columns a select names, as PostgREST answers. */
const pick = (row: Row, columns: string): Row =>
    Object.fromEntries(columns.split(",").map((c) => c.trim()).filter((c) => c in row).map((c) => [c, row[c]]));

/**
 * Answers the orders reads (exact numbers with `in`, refund and replacement
 * numbers with an `or` of likes) and the shipments read by case id, with its
 * order embedded (`orders!inner(...)`), each with only the columns selected.
 */
function fakeDb(orders: Row[], shipments: Row[] = []) {
    const from = (table: string) => {
        let rows: Row[] = table === "orders" ? orders : table === "prime_shipments" ? shipments : [];
        let columns = "";
        const builder = {
            select: (selected: string) => ((columns = selected), builder),
            eq: () => builder,
            is: () => builder,
            in: (col: string, values: unknown[]) => ((rows = rows.filter((r) => values.includes(r[col]))), builder),
            or: (filter: string) => {
                const prefixes = filter.split(",").map((f) => f.replace(/^order_id\.like\./, "").replace(/%$/, ""));
                rows = rows.filter((r) => prefixes.some((p) => String(r.order_id).startsWith(p)));
                return builder;
            },
            then: (resolve: (r: unknown) => void) => {
                const embed = /^(.*?),?\s*orders!inner\((.*)\)$/.exec(columns);
                const data = embed
                    ? rows.map((r) => ({ ...pick(r, embed[1] ?? ""), orders: pick(r.orders as Row, embed[2] ?? "") }))
                    : rows.map((r) => pick(r, columns));
                resolve({ data, error: null });
            },
        };
        return builder;
    };
    return { from } as unknown as Parameters<typeof matchPrimeCases>[0];
}

const order = (over: Row): Row => ({
    id: `id-${String(over.order_id)}`,
    customer_name: null,
    price: 36_750,
    delivery_fee: 0,
    payment_status: "cod",
    status: "in_transit",
    is_return: false,
    ...over,
});

describe("primeAmountAsExpected", () => {
    const money = { payment_status: "cod", is_return: false, is_replacement: false };
    it.each([
        ["a refund's payout", { ...money, price: -40_000, delivery_fee: 5_000, is_return: true }, -35_000, true],
        ["a refund's 1 IQD placeholder", { ...money, price: -40_000, delivery_fee: 5_000, is_return: true }, 1, true],
        ["a refund paid less", { ...money, price: -40_000, delivery_fee: 5_000, is_return: true }, -30_000, false],
        ["a replacement that collects", { ...money, price: 5_000, delivery_fee: 5_000, is_replacement: true }, 10_000, true],
        ["a replacement that pays the customer", { ...money, price: -8_000, delivery_fee: 5_000, is_replacement: true }, -3_000, true],
        ["1 IQD on a replacement that collects", { ...money, price: 5_000, delivery_fee: 5_000, is_replacement: true }, 1, false],
    ])("%s", (_name, order, amount, expected) => {
        expect(primeAmountAsExpected(order, amount)).toBe(expected);
    });
});

const ours = (orderNumber: string, collect: number, status = "in_transit"): PrimeStatementOurs => ({
    orderId: `id-${orderNumber}`,
    orderNumber,
    customerName: null,
    collect,
    fee: null,
    status,
    linked: false,
});

describe("receiptCollect", () => {
    it("is negative on a refund trip: the refund plus the pickup fee kept", () => {
        expect(receiptCollect(order({ order_id: "RTN-3907-1", price: -44_750, delivery_fee: 5_000, is_return: true }) as never)).toBe(-39_750);
    });
    it("is the cash on delivery on any other order", () => {
        expect(receiptCollect(order({ order_id: "7365" }) as never)).toBe(36_750);
        expect(receiptCollect(order({ order_id: "7434", payment_status: "prepaid" }) as never)).toBe(0);
    });
});

describe("pickReceiptOrder", () => {
    it("takes the order whose amount Prime collected", () => {
        const list = [ours("4030", 36_750, "completed"), ours("RTN-4030-1", -31_750)];
        expect(pickReceiptOrder(list, -31_750)?.orderNumber).toBe("RTN-4030-1");
        expect(pickReceiptOrder(list, 36_750)?.orderNumber).toBe("4030");
    });
    it("else one still on the road, newest first", () => {
        const list = [ours("RTN-4030-1", -31_750, "refund_delivered"), ours("RTN-4030-2", -29_750)];
        expect(pickReceiptOrder(list, 1)?.orderNumber).toBe("RTN-4030-2");
        expect(pickReceiptOrder([], 1)).toBeNull();
    });
});

describe("matchPrimeCases", () => {
    it("places a refund trip printed with its base number on the refund order", async () => {
        const db = fakeDb([
            order({ order_id: "RTN-3907-1", price: -44_750, delivery_fee: 5_000, is_return: true }),
            order({ order_id: "7365" }),
            order({ order_id: "RTN-9999-1", price: -10_000, delivery_fee: 5_000, is_return: true }),
        ]);
        const cases = [
            { caseid: 11, custReceiptNoOri: "3907", receiptAmtIqd: -39_750, shipmentCharge: 5_000 },
            { caseid: 12, custReceiptNoOri: "7365", receiptAmtIqd: 36_750, shipmentCharge: 5_000 },
        ] as PrimeManifestCase[];
        const { rows, summary } = await matchPrimeCases(db, "t1", cases);

        expect(rows.map((r) => [r.receipt, r.ours?.orderNumber, r.kind])).toEqual([
            ["3907", "RTN-3907-1", "match"],
            ["7365", "7365", "match"],
        ]);
        expect(summary).toEqual(expect.objectContaining({ matched: 2, unknown: 0 }));
    });

    it("reconciles a refund trip matched by case id against the same signed figure as by receipt", async () => {
        const refund = order({ order_id: "RTN-3907-1", price: -44_750, delivery_fee: 5_000, is_return: true });
        const db = fakeDb([], [{ case_id: 21, shipment_charge: 5_000, orders: refund }]);
        const cases = [{ caseid: 21, custReceiptNoOri: "3907", receiptAmtIqd: -39_750, shipmentCharge: 5_000 }] as PrimeManifestCase[];
        const { rows, summary } = await matchPrimeCases(db, "t1", cases);

        expect(rows[0]?.ours).toMatchObject({ orderNumber: "RTN-3907-1", collect: -39_750, linked: true });
        expect(rows[0]?.kind).toBe("match");
        expect(summary).toEqual(expect.objectContaining({ matched: 1, different: 0, diff: 0 }));
        const byReceipt = await matchPrimeCases(fakeDb([refund]), "t1", [{ ...cases[0], caseid: 99 }] as PrimeManifestCase[]);
        expect(byReceipt.rows[0]?.ours?.collect).toBe(rows[0]?.ours?.collect);
    });
});
