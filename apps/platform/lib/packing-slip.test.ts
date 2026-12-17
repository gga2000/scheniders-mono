import { describe, expect, it } from "vitest";
import { needsPackingSlip, packingSlipHTML, slipPieces, PACKING_SLIP_MAX_ROWS } from "@/lib/packing-slip";
import { orderBoxes, shippingLabelsDocument, type LabelBrand } from "@/lib/shipping-labels";
import type { Order, OrderItem } from "@/lib/supabase";

const line = (name: string, quantity = 1, extra: Partial<OrderItem> = {}) => ({ name, quantity, price: 1000, ...extra }) as OrderItem;
const order = (items: OrderItem[], extra: Partial<Order> = {}) =>
    ({
        id: "u1",
        order_id: "4261216001",
        customer_name: "زهراء علي",
        phone: "07701234567",
        city: "بغداد",
        address_details: "الكرادة",
        items,
        price: 30000,
        status: "confirmed",
        created_at: "2026-12-16T08:00:00Z",
        ...extra,
    }) as Order;
const brand: LabelBrand = { primeLogo: false, shopLogo: null, shop: null, warnings: [], ownWarning: "", rule: null, customerNote: "" };
const pages = (html: string) => html.match(/class="label-page"/g)?.length ?? 0;

describe("packing slip", () => {
    it("is for orders that send three pieces or more", () => {
        expect(slipPieces(order([line("فيوجن", 2), line("انفوي")]))).toBe(3);
        expect(needsPackingSlip(order([line("فيوجن", 2), line("انفوي")]))).toBe(true);
        expect(needsPackingSlip(order([line("فيوجن", 2)]))).toBe(false);
        expect(needsPackingSlip(order([line("فيوجن", 3)], { is_return: true }))).toBe(false);
        expect(needsPackingSlip(order([line("فيوجن", 3)], { is_replacement: true }))).toBe(true);
    });

    it("draws a tick box per piece, the size, the marks and the line note, all escaped", () => {
        const html = packingSlipHTML(
            order([line("قميص <b>", 3, { variant_name: "XL", gift_wrap: true }), line("انفوي", 1, { is_open_box: true, note: "بدون كارت" })]),
        );
        const ticks = [...html.matchAll(/<span class="ps-ticks">(.*?)<\/span>/g)].map((m) => m[1].match(/<i><\/i>/g)?.length);
        expect(ticks).toEqual([3, 1]);
        expect(html).toContain("قميص &lt;b&gt;");
        expect(html).toContain(">XL<");
        expect(html).toContain("هدية");
        expect(html).toContain("اوبن بوكس");
        expect(html).toContain("بدون كارت");
        expect(html).toContain("4261216001");
    });

    it("caps the rows and points to the pull list for the rest", () => {
        const many = Array.from({ length: PACKING_SLIP_MAX_ROWS + 3 }, (_, i) => line(`منتج ${i}`));
        const html = packingSlipHTML(order(many));
        expect(html.match(/class="ps-row"/g)).toHaveLength(PACKING_SLIP_MAX_ROWS - 1);
        expect(html).toContain("+4 منتج ثاني");
    });
});

describe("labels document: boxes and slips", () => {
    it("prints one label per box, each with its box place, and counts every box in the run", () => {
        const two = order([line("فيوجن", 2)], { id: "a", parcel_count: 2 });
        const one = order([line("انفوي")], { id: "b" });
        const html = shippingLabelsDocument([two, one], brand);
        expect(pages(html)).toBe(3);
        expect(html).toContain('<span class="dl-box">');
        expect(html.match(/class="dl-box"/g)).toHaveLength(2);
        // Run places 1..3 of 3.
        expect(html.match(/<span class="dl-run"><b>\d<\/b>/g)).toHaveLength(3);
        expect(html).toContain("<b>3</b></span>");
    });

    it("adds the slip after the labels of a 3+ piece order only when the shop has it on", () => {
        const big = order([line("فيوجن", 3)], { parcel_count: 2 });
        expect(pages(shippingLabelsDocument([big], { ...brand, packingSlip: true }))).toBe(3);
        expect(pages(shippingLabelsDocument([big], brand))).toBe(2);
        expect(pages(shippingLabelsDocument([order([line("فيوجن", 2)])], { ...brand, packingSlip: true }))).toBe(1);
    });

    it("reads a missing or odd box count as one box", () => {
        expect(orderBoxes({})).toBe(1);
        expect(orderBoxes({ parcel_count: 0 })).toBe(1);
        expect(orderBoxes({ parcel_count: 40 })).toBe(9);
    });
});

describe("lines sold by the kilo, metre or litre", () => {
    const honey = line("عسل", 6, { unit: "kg", unit_step: 0.25 });
    it("count as one piece and print their amount, on the slip, the label and the courier file", async () => {
        expect(slipPieces(order([honey, line("شمع", 2)]))).toBe(3);
        const slip = packingSlipHTML(order([honey, line("شمع", 2)]));
        expect(slip).toContain("1.5");
        const ticks = [...slip.matchAll(/<span class="ps-ticks">(.*?)<\/span>/g)].map((m) => m[1].match(/<i><\/i>/g)?.length);
        expect(ticks).toEqual([1, 2]);
        const label = shippingLabelsDocument([order([honey])], brand);
        expect(label).toMatch(/dl-q dl-qa">1\.5/);
        const { totalQuantity, productType } = await import("@/lib/shipping/courier-sheets");
        const o = order([honey, line("شمع", 2)]);
        expect(totalQuantity(o)).toBe(3);
        expect(productType(o)).toContain("عسل 1.5");
    });
});
