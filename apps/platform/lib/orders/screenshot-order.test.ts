import { describe, expect, it } from "vitest";
import { orderCatalogue, type CatalogueProduct } from "./order-catalogue";
import type { OrderRead } from "./order-read";
import { ScreenshotOrderSchema, screenshotOrderOf } from "./screenshot-order";

const shirt: CatalogueProduct = {
    id: "shirt",
    name: "تيشيرت قطن أسود",
    price: 15000,
    variants: [
        { id: "s", name: "S", display_order: 0 },
        { id: "l", name: "L", price: 17000, display_order: 1 },
    ],
};
const bag: CatalogueProduct = { id: "bag", name: "حقيبة ظهر جلد", price: 45000, image_url: "bag.jpg" };
const catalogue = orderCatalogue([shirt, bag]);

const read: OrderRead = {
    customer_name: "زينب علي",
    phone: "07700000003",
    secondary_phone: "",
    city: "بغداد",
    address: "الكرادة قرب ساحة الواثق",
    notes: "اللون الأسود",
    payment: "cod",
    delivery: "",
    source: "whatsapp",
    items: [{ ref: 2, quantity: 2 }, { ref: 3, quantity: 1 }],
};

describe("screenshotOrderOf", () => {
    it("turns the numbers read into this store's order lines, at each size's price", () => {
        const order = screenshotOrderOf(read, catalogue);
        expect(order.lines).toEqual([
            { product_id: "shirt", variant_id: "l", variant_name: "L", name: "تيشيرت قطن أسود", price: 17000, quantity: 2, image_url: "", tag_color: "#22c55e", is_open_box: false },
            { product_id: "bag", name: "حقيبة ظهر جلد", price: 45000, quantity: 1, image_url: "bag.jpg", tag_color: "#22c55e", is_open_box: false },
        ]);
        expect(order).not.toHaveProperty("items");
        expect(order).toMatchObject({ customer_name: "زينب علي", city: "بغداد", notes: "اللون الأسود", payment: "cod", source: "whatsapp" });
    });

    it("adds no line for a number the list does not have", () => {
        expect(screenshotOrderOf({ ...read, items: [{ ref: 9, quantity: 1 }] }, catalogue).lines).toEqual([]);
        expect(screenshotOrderOf(read, []).lines).toEqual([]);
    });

    it("keeps a phone that is not an Iraqi mobile as read and says why", () => {
        const order = screenshotOrderOf({ ...read, phone: "0770000003", secondary_phone: "077012345678" }, catalogue);
        expect([order.phone, order.phone_issue]).toEqual(["0770000003", "too_short"]);
        expect([order.secondary_phone, order.secondary_phone_issue]).toEqual(["077012345678", "too_long"]);
        expect(screenshotOrderOf(read, catalogue)).toMatchObject({ phone_issue: null, secondary_phone_issue: null });
    });
});

describe("ScreenshotOrderSchema", () => {
    it("reads back what the server sends", () => {
        const order = screenshotOrderOf({ ...read, phone: "0770000003" }, catalogue);
        expect(ScreenshotOrderSchema.parse(JSON.parse(JSON.stringify(order)))).toEqual(order);
    });

    it("makes a missing or wrong field empty instead of failing", () => {
        expect(ScreenshotOrderSchema.parse({ customer_name: 5, payment: "card", delivery: "midnight", source: "fax", lines: "x", phone_issue: "odd" })).toEqual({
            customer_name: "", phone: "", secondary_phone: "", city: "", address: "", notes: "",
            payment: "", delivery: "", source: "", lines: [], phone_issue: null, secondary_phone_issue: null,
        });
    });
});
