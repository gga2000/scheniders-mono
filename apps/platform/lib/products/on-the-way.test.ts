import { expect, it } from "vitest";
import { arrivalDay, dayAfter, daysUntilDay, groupOnTheWay, onTheWayRowsSchema } from "./on-the-way";

const NOW = Date.parse("2026-12-24T22:30:00Z"); // already 25 December in Baghdad
const line = (id: string, po: string, over: object = {}) => ({
    id, product_id: "shirt", variant_id: null, product_name: "قميص", variant_name: null, quantity_ordered: 10, quantity_received: 0,
    products: { sell_unit: null, unit_step: null }, purchase_orders: { id: po, po_number: po, status: "sent", supplier_name: "أبو حسن", expected_date: "2026-12-31" }, ...over,
});

it("adds up what each order and each size still gets, the soonest order first", () => {
    const rows = onTheWayRowsSchema.parse([
        line("1", "PO-2", { variant_id: "M", variant_name: "M", quantity_received: 4 }),
        line("2", "PO-2", { variant_id: "L", variant_name: "L" }),
        line("3", "PO-2", { product_id: "done", product_name: "وصل", quantity_received: 10 }),
        line("4", "PO-1", { variant_id: "M", purchase_orders: [{ id: "PO-1", po_number: "PO-1", status: "partial", supplier_name: null, expected_date: "2026-12-27" }] }),
        line("6", "PO-0", { product_id: "bag", product_name: "شنطة", purchase_orders: { id: "PO-0", po_number: "PO-0", status: "draft", supplier_name: null, expected_date: "2026-12-26" } }),
        line("5", "PO-3", { product_id: "perfume", product_name: "عطر", products: { sell_unit: "kg", unit_step: 0.25 }, purchase_orders: { id: "PO-3", po_number: "PO-3", status: "sent", supplier_name: null, expected_date: null } }),
    ]);
    const { orders, coming } = groupOnTheWay(rows);
    expect(orders.map((o) => [o.number, o.pieces, o.products.length])).toEqual([["PO-1", 10, 1], ["PO-2", 16, 1], ["PO-3", 10, 1], ["PO-0", 10, 1]]);
    expect(orders[1].products[0].sizes).toEqual([{ name: "M", pieces: 6 }, { name: "L", pieces: 10 }]);
    // How it is sold comes along: 10 of 250 g are 2.5 kg.
    expect(orders[2].products[0]).toMatchObject({ pieces: 10, sell_unit: "kg", unit_step: 0.25 });
    expect([...coming]).toEqual([["M", 16], ["L", 10], ["bag", 10], ["perfume", 10]]);
});

it("counts days from Baghdad's today", () => {
    expect(daysUntilDay("2026-12-25", NOW)).toBe(0);
    expect(daysUntilDay("2026-12-24", NOW)).toBe(-1);
    expect(dayAfter(NOW, 7)).toBe("2027-01-01");
    expect(arrivalDay("2026-12-31", NOW, "en")).toBe("Thursday");
    expect(arrivalDay("2027-01-14", NOW, "en")).toBe("Thursday, Jan 14");
});
