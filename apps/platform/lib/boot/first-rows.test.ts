import { describe, expect, it } from "vitest";
import type { Order } from "@/types/order";
import { openingView, NARROWED, type OpeningView } from "./orders";
import { FIRST_ROWS, firstRows } from "./first-rows";

const NOW = Date.parse("2026-12-24T12:00:00Z"); // 15:00 in Baghdad
const TODAY: OpeningView = { from: "2026-12-24", to: "2026-12-24", status: "all", narrowed: false };

function order(n: number, over: Partial<Order> = {}): Order {
    return {
        id: `o-${n}`,
        order_id: `426122400${n}`,
        customer_name: `زبون ${n}`,
        phone: "07700000001",
        city: "بغداد",
        address_details: "الكرادة قرب الجسر",
        status: "new",
        price: 34750,
        delivery_fee: 0,
        discount: 0,
        items: [{ name: "عطر انفوي", quantity: 1, price: 34750 }],
        created_at: new Date(NOW - n * 60_000).toISOString(),
        ...over,
    } as Order;
}
const names = (rows: Order[], view: OpeningView = TODAY) => firstRows(rows, view, NOW).map((row) => row.name);

describe("the first orders as text", () => {
    it("words an order the way its card does", () => {
        expect(firstRows([order(4)], TODAY, NOW)).toEqual([{
            name: "زبون 4",
            id: "#4261224004",
            date: "24/12",
            time: "02:56 م",
            age: expect.stringContaining("4"),
            products: "عطر انفوي ×1",
            phone: "0770 000 0001",
            place: "بغداد · الكرادة",
            total: expect.stringContaining("34,750"),
        }]);
    });

    it("folds sizes, joins products, and shortens old and cart numbers as the card does", () => {
        const shirt = (variant_name: string) => ({ name: "تيشيرت", variant_name, product_id: "p-1", quantity: 1, price: 10000 });
        const [row] = firstRows([order(1, { order_id: "LF-5457-178", items: [shirt("M"), shirt("L"), { name: "حزام", quantity: 2, price: 5000 }] as Order["items"] })], TODAY, NOW);
        expect(row).toMatchObject({ id: "#5457", products: "تيشيرت M L ×2 + حزام ×2" });
        expect(firstRows([order(1, { order_id: "CHK-901" })], TODAY, NOW)[0].id).toBe("CHK 901");
    });

    it("keeps an order with missing parts readable", () => {
        const bare = order(1, { items: null as unknown as Order["items"], city: "", address_details: "", phone: "" });
        expect(firstRows([bare], TODAY, NOW)[0]).toMatchObject({ products: "", phone: "", place: "" });
    });

    it("is the top of the list: pinned first, parked for a later day last, newest first", () => {
        const rows = [order(1, { scheduled_date: "2026-12-26" }), order(3), order(2), order(5, { is_pinned: true })];
        expect(names(rows)).toEqual(["زبون 5", "زبون 2", "زبون 3", "زبون 1"]);
        expect(names(Array.from({ length: 9 }, (_, i) => order(i + 1)))).toHaveLength(FIRST_ROWS);
    });

    it("follows the saved status and days, and leaves out stock taken in person", () => {
        const rows = [order(1, { status: "confirmed" }), order(2), order(3, { take_kind: "staff" }), order(4, { created_at: "2026-12-22T10:00:00Z" })];
        expect(names(rows)).toEqual(["زبون 1", "زبون 2"]);
        expect(names(rows, { ...TODAY, status: "confirmed" })).toEqual(["زبون 1"]);
        expect(names(rows, { ...TODAY, status: "no such status" })).toEqual([]);
    });

    it("is empty for a view only the page can work out", () => {
        expect(names([order(1)], { ...TODAY, narrowed: true })).toEqual([]);
        expect(names([order(1, { status: "in_transit" })], { ...TODAY, status: "in_transit" })).toEqual([]);
    });
});

describe("the view a request names", () => {
    const view = (saved: unknown, user = "u-1") => openingView(JSON.stringify(saved), user, NOW);

    it("is the user's own saved filter, else all of today's orders", () => {
        const saved = [["u-1", "2026-12-20", "2026-12-21", "confirmed"], ["u-2", "2026-12-20", "2026-12-21", ""]];
        expect(view(saved)).toEqual({ from: "2026-12-20", to: "2026-12-21", status: "confirmed", narrowed: false });
        expect(view(saved, "u-2")).toMatchObject({ status: "all", narrowed: false });
        expect(view(saved, "u-3")).toEqual(TODAY);
    });

    it("is not known when the filter narrows further, or the page did not say", () => {
        expect(view([["u-1", "2026-12-20", "2026-12-21", NARROWED]])).toMatchObject({ narrowed: true });
        expect(view([["u-1", "2026-12-20", "2026-12-21"]])).toMatchObject({ from: "2026-12-20", narrowed: true });
    });
});
