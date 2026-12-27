import { describe, expect, it } from "vitest";
import { ORDER_PHOTO_PX } from "@/lib/orders/phone-card";
import type { Order } from "@/types/order";
import { thumbSrc } from "@scheniders/ui/thumb-src";
import { firstPhoneOrders } from "./first-phone-orders";
import { FIRST_PHONE_ROWS } from "./first-text";
import type { BootOrders, OpeningView } from "./orders";

/** The phone's Orders page as text, worded by what the page itself uses. */

const NOW = Date.parse("2026-12-24T12:00:00Z"); // 15:00 in Baghdad
const TODAY: OpeningView = { from: "2026-12-24", to: "2026-12-24", status: "all", narrowed: false };
const PHOTO = "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/product-images/a.webp";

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
const words = (rows: Order[], view: OpeningView = TODAY, shop: { hasOrders?: boolean; calls?: BootOrders["calls"] } = {}) =>
    firstPhoneOrders(rows, view, { hasOrders: true, calls: undefined, ...shop }, NOW);
const rowsOf = (first: ReturnType<typeof words>) => Array.from({ length: FIRST_PHONE_ROWS + 1 }, (_, i) => first[`row-${i}`]).filter(Boolean);

describe("the phone's first orders as text", () => {
    it("words an order the way its card does", () => {
        const first = words([order(4, { items: [{ name: "عطر انفوي", quantity: 2, price: 34750, image_url: PHOTO }, { name: "حزام", quantity: 1, price: 5000 }] as Order["items"] })]);
        expect(first["row-0"]).toMatchObject({
            look: "order",
            name: "زبون 4",
            amount: expect.stringContaining("34,750"),
            product: "عطر انفوي",
            quantity: "×2",
            others: "+1",
            number: "#4261224004",
            status: "جديد",
            statusIcon: "#icon-status-new",
            tel: "tel:07700000001",
            contacts: "",
            photo: thumbSrc(PHOTO, ORDER_PHOTO_PX)?.srcSet,
        });
        expect(first["row-0"].place).toContain("بغداد");
        expect(first["row-0"].age).toContain("4");
    });

    it("names what an order's outline shows, or leaves out", () => {
        const looks = rowsOf(words([
            order(1, { status: "cancelled" }),
            order(2, { phone: "" }),
            order(3, { ad_channel: "tiktok", notes: "" } as Partial<Order>),
        ]));
        expect(looks.map((row) => row.look?.split(" "))).toEqual([["order", "lost"], ["order", "marks", "nophone"], ["order"]]);
        expect(looks[1]).toMatchObject({ mark0: expect.stringMatching(/./), mark0Icon: expect.stringMatching(/^#icon-mark-/), mark0Colour: expect.stringMatching(/text-/), tel: "" });
        expect(looks[2]).toMatchObject({ adIcon: "#icon-ad-tiktok" });
        expect(looks[0].adIcon).toBe("");
    });

    it("lights the open tab, counts each one's list, and names a rare one only while it holds orders", () => {
        const first = words([order(1), order(2), order(3, { status: "rejected" }), order(4, { status: "in_transit" })]);
        expect(first["tab-all"]).toEqual({ look: "on", count: "4" });
        expect(first["tab-new"]).toEqual({ look: "off", count: "2" });
        expect(first["tab-rejected"]).toEqual({ look: "off", count: "1" });
        expect(first["tab-refunds"]).toBeUndefined();
        // Counted from every day, which the page reads apart.
        expect(first["tab-in_transit"]).toEqual({ look: "off", count: "" });
    });

    it("offers the orders to call one after another from two on, on a day without orders too", () => {
        const calls = (count: number): BootOrders["calls"] => ({ status: "new", count });
        expect(words([order(1), order(2)]).run).toBeUndefined();
        expect(words([order(1)], TODAY, { calls: calls(1) }).run).toBeUndefined();
        expect(words([order(1)], TODAY, { calls: calls(4) }).run).toEqual({ count: "4", label: "طلبات جديدة تنتظر اتصال", action: "ابدأ" });
        expect(words([], TODAY, { calls: calls(2) })).toMatchObject({ run: { count: "2" }, list: { look: "none" } });
    });

    it("puts a heading over each day once there are several, and orders put off to a later day last", () => {
        const first = words([order(1), order(2, { created_at: "2026-12-23T09:00:00Z" }), order(3, { scheduled_date: "2026-12-27" })], { ...TODAY, from: "2026-12-20" });
        expect(rowsOf(first).map((row) => (row.look === "heading" ? row.day : row.name))).toEqual(["اليوم", "زبون 1", "أمس", "زبون 2", "مجدولة ليوم ثاني"]);
        expect(first["row-0"].count).toBe("طلب واحد");
        expect(rowsOf(words([order(1), order(2)])).map((row) => row.name)).toEqual(["زبون 1", "زبون 2"]);
    });

    it("tells a quiet day from a shop that never had an order", () => {
        expect(words([]).list).toEqual({ look: "none" });
        expect(words([], TODAY, { hasOrders: false }).list).toEqual({ look: "noOrders" });
        expect(words([order(1)], { ...TODAY, status: "confirmed" }).list).toEqual({ look: "none" });
        expect(words([order(1)]).list).toEqual({ look: "rows" });
    });

    it("says only the days for a view the page has to work out", () => {
        expect(words([order(1)], { ...TODAY, narrowed: true })).toEqual({ period: { label: "اليوم" } });
        const road = words([order(1, { status: "in_transit" })], { ...TODAY, status: "in_transit" });
        expect(road["tab-in_transit"]).toEqual({ look: "on", count: "" });
        expect(road.list).toBeUndefined();
        expect(rowsOf(road)).toEqual([]);
    });
});
