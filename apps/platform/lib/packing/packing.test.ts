import { describe, expect, it } from "vitest";
import { buildPullList, pullPieces } from "@/lib/packing/pull-list";
import { barcodeKey, classifyProductScan, findDeskOrder, packLines, serialsLeft, serialTaken, serialTarget, serialWrites, startSerials, stickerConfirms, stickerTarget, packVerifiedBy, stillOnDesk } from "@/lib/packing/pack-scan";
import { readOrderPacks, summarizePacks, type OrderPack } from "@/lib/packing/order-packs";
import { pullListDocument } from "@/lib/packing/pull-list-print";
import type { StockTodayItem } from "@/lib/orders/stock-today";
import type { OrderItem } from "@/types/order";

const item = (over: Partial<OrderItem> & { name: string }): OrderItem => ({ quantity: 1, price: 1000, ...over });
const order = (id: string, items: OrderItem[]) => ({ id, items });
const lane = (onHand: number) => ({ onHand, reserved: 0, left: onHand, today: 0, waiting: 0 });
const stockRow = (productId: string, onHand: number, variantId: string | null = null): StockTodayItem => ({
    key: productId, productId, variantId, editable: true, name: productId, shortName: productId, variantName: null,
    sku: null, imageUrl: null, lowAt: 0, fresh: lane(onHand), openBox: null, state: "ok",
});

describe("buildPullList", () => {
    it("sums a product across one-piece and multi-piece orders", () => {
        const lines = buildPullList(
            [
                order("a", [item({ name: "Envoy", product_id: "p1" })]),
                order("b", [item({ name: "Envoy", product_id: "p1", quantity: 2 }), item({ name: "Fusion", product_id: "p2" })]),
                order("c", [item({ name: "Envoy", product_id: "p1" })]),
            ],
            [stockRow("p1", 3), stockRow("p2", 10)],
        );
        expect(lines.map((l) => [l.name, l.pieces, l.orders, l.onHand, l.short])).toEqual([
            ["Envoy", 4, 3, 3, true],
            ["Fusion", 1, 1, 10, false],
        ]);
        expect(pullPieces(lines)).toBe(5);
    });

    it("keeps sizes and open boxes on their own lines", () => {
        const lines = buildPullList(
            [
                order("a", [item({ name: "Shirt", product_id: "p1", variant_id: "v1", variant_name: "M" })]),
                order("b", [item({ name: "Shirt", product_id: "p1", variant_id: "v2", variant_name: "L" })]),
                order("c", [item({ name: "Envoy", product_id: "p2", is_open_box: true })]),
                order("d", [item({ name: "Envoy", product_id: "p2" })]),
            ],
            [],
        );
        expect(lines).toHaveLength(4);
        expect(lines.every((l) => l.onHand === null && !l.short)).toBe(true);
        expect(lines.filter((l) => l.openBox)).toHaveLength(1);
    });

    it("pulls a build-your-own box piece by piece and counts unit-per-line orders once", () => {
        const lines = buildPullList(
            [
                order("a", [item({ name: "Box", product_id: "box", quantity: 2, box_pieces: [{ product_id: "p1", name: "Soap" }, { product_id: "p2", name: "Oil" }] })]),
                // Stored one line per unit (old ingest): merged before counting.
                order("b", [item({ name: "Soap", product_id: "p1" }), item({ name: "Soap", product_id: "p1" })]),
            ],
            [],
        );
        expect(lines.find((l) => l.name === "Soap")).toMatchObject({ pieces: 4, orders: 2 });
        expect(lines.find((l) => l.name === "Oil")).toMatchObject({ pieces: 2, orders: 1 });
        expect(lines.some((l) => l.name === "Box")).toBe(false);
    });

    it("groups products without an id by name", () => {
        const lines = buildPullList([order("a", [item({ name: "عطر " })]), order("b", [item({ name: "عطر" })])], []);
        expect(lines).toHaveLength(1);
        expect(lines[0].pieces).toBe(2);
    });
});

describe("packing station rules", () => {
    const book = new Map([[barcodeKey("p1"), "111"], [barcodeKey("p2"), "222"], [barcodeKey("p3", "v1"), "333"]]);
    const parcel = { items: [item({ name: "Envoy", product_id: "p1", quantity: 2 }), item({ name: "Hand made" }), item({ name: "Shirt", product_id: "p3", variant_id: "v1", gift_wrap: true })] };
    const lines = packLines(parcel, book);

    it("gives each line its barcode, or none for a product without one", () => {
        expect(lines.map((l) => [l.name, l.quantity, l.barcode, l.giftWrap])).toEqual([
            ["Envoy", 2, "111", false],
            ["Hand made", 1, null, false],
            ["Shirt", 1, "333", true],
        ]);
    });

    it("reads a scan as the right line, a repeat, a wrong product or something else", () => {
        const none = new Set<string>();
        expect(classifyProductScan("111", lines, none, book)).toEqual({ kind: "line", key: lines[0].key });
        expect(classifyProductScan(" 111 ", lines, new Set([lines[0].key]), book)).toEqual({ kind: "repeat", key: lines[0].key });
        expect(classifyProductScan("222", lines, none, book)).toEqual({ kind: "wrong" });
        expect(classifyProductScan("4261207005", lines, none, book)).toEqual({ kind: "unknown" });
        expect(classifyProductScan("", lines, none, book)).toEqual({ kind: "unknown" });
    });

    it("records barcode only when no line was tapped or lacks a barcode", () => {
        const scanned = packLines({ items: [item({ name: "Envoy", product_id: "p1" })] }, book);
        expect(packVerifiedBy(scanned, new Set())).toBe("barcode");
        expect(packVerifiedBy(scanned, new Set([scanned[0].key]))).toBe("photo");
        expect(packVerifiedBy(lines, new Set())).toBe("photo");
    });

    it("finds a desk order by full number, receipt number or short number", () => {
        const desk = [
            { id: "1", order_id: "4261207005", sequence_number: 4030 },
            { id: "2", order_id: "RPL-4261207005-1", sequence_number: 4031 },
        ];
        expect(findDeskOrder(desk, "4261207005")?.id).toBe("1");
        expect(findDeskOrder(desk, "RPL-4261207005-1")?.id).toBe("2");
        expect(findDeskOrder(desk, "4031")?.id).toBe("2");
        expect(findDeskOrder(desk, "999")).toBeNull();
        expect(findDeskOrder(desk, "  ")).toBeNull();
    });

    it("stops a parcel whose order left the desk", () => {
        expect(stillOnDesk({ status: "confirmed" })).toBe(true);
        expect(stillOnDesk({ status: "return_pending" })).toBe(true);
        expect(stillOnDesk({ status: "cancelled" })).toBe(false);
        expect(stillOnDesk({ status: "in_transit" })).toBe(false);
        expect(stillOnDesk({ status: "confirmed", deleted_at: "2026-12-16T00:00:00Z" })).toBe(false);
    });
});

describe("order packs", () => {
    const pack = (orderId: string, over: Partial<OrderPack> = {}): OrderPack => ({
        orderId, state: "packed", verified: "photo", reason: null, note: null, wrongScans: 0, packedBy: "u1", packedAt: "2026-12-16T01:00:00Z", ...over,
    });

    it("reads rows and refuses a shape it does not know", () => {
        const rows = [{ order_id: "a", state: "cannot", verified: null, reason: "damaged", note: null, wrong_scans: 1, packed_by: null, packed_at: "2026-12-16T01:00:00Z" }];
        expect(readOrderPacks(rows)[0]).toMatchObject({ orderId: "a", state: "cannot", reason: "damaged", wrongScans: 1, packedBy: null });
        expect(() => readOrderPacks([{ order_id: "a", state: "shipped" }])).toThrow();
    });

    it("sums who packed a run, what was not checked and the wrong products caught", () => {
        const packs = new Map([
            ["a", pack("a")],
            ["b", pack("b", { packedBy: "u2", wrongScans: 2 })],
            ["c", pack("c")],
            ["d", pack("d", { state: "cannot", verified: null, reason: "out_of_stock", wrongScans: 1 })],
            ["e", pack("e", { packedBy: null })],
        ]);
        expect(summarizePacks(["a", "b", "c", "d", "e", "f"], packs)).toEqual({
            byPacker: [{ packedBy: "u1", count: 2 }, { packedBy: "u2", count: 1 }, { packedBy: "", count: 1 }],
            packed: 4,
            cannot: 1,
            unchecked: 1,
            wrongCaught: 3,
        });
    });
});

describe("pullListDocument", () => {
    it("escapes product names", () => {
        const html = pullListDocument(
            [{ key: "k", name: "<b>x</b>", variantName: null, imageUrl: null, openBox: true, pieces: 3, amount: null, orders: 1, onHand: null, short: false }],
            { title: "قائمة السحب", summary: "s", openBox: "علبة مفتوحة" },
        );
        expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
        expect(html).not.toContain("<b>x</b>");
        expect(html).toContain("علبة مفتوحة");
    });
});

describe("serial numbers at packing", () => {
    const order = {
        items: [
            item({ name: "Phone", product_id: "phone", quantity: 2 }),
            item({ name: "Case", product_id: "case" }),
        ],
    };
    const lines = packLines(order, new Map([["case", "111"]]), new Set(["phone"]));
    const [phone, cover] = lines;

    it("asks only for the tracked product, one number per piece", () => {
        expect(lines.map((l) => l.serials)).toEqual([true, false]);
        expect(serialsLeft(phone, new Map())).toBe(2);
        expect(serialsLeft(phone, new Map([[phone.key, ["A"]]]))).toBe(1);
        expect(serialsLeft(cover, new Map())).toBe(0);
    });

    it("takes a number before the photo tap when only one tracked line waits and it has no barcode", () => {
        expect(serialTarget(lines, new Set(), new Map())?.key).toBe(phone.key);
        const withBarcode = packLines(order, new Map([["phone", "222"]]), new Set(["phone"]));
        expect(serialTarget(withBarcode, new Set(), new Map())).toBeNull();
        expect(serialTarget(withBarcode, new Set([withBarcode[0].key]), new Map())?.key).toBe(withBarcode[0].key);
        const twoPhones = packLines(order, new Map(), new Set(["phone", "case"]));
        expect(serialTarget(twoPhones, new Set(), new Map())).toBeNull();
    });

    it("puts a sticker on the line of its product, before or after that line is confirmed", () => {
        const sized = { items: [item({ name: "Oud", product_id: "oud", quantity: 2 }), item({ name: "Shirt", product_id: "shirt", variant_id: "s" }), item({ name: "Shirt", product_id: "shirt", variant_id: "m" })] };
        const stickers = new Set(["oud", "shirt"]);
        const open = packLines(sized, new Map([["oud", "111"]]), stickers, stickers);
        const [oud, small, medium] = open;
        const none = new Set<string>();
        expect(open.map((l) => l.sticker)).toEqual([true, true, true]);
        expect(stickerTarget(open, none, new Map(), "oud")).toBe(oud);
        expect(stickerTarget(open, none, new Map([[oud.key, ["A", "B"]]]), "oud")).toBeNull();
        expect(stickerTarget(open, none, new Map(), "phone")).toBeNull();
        // Its sticker does not say the size: the packer confirms one first.
        expect(stickerTarget(open, none, new Map(), "shirt")).toBe("which");
        expect(stickerTarget(open, new Set([medium.key]), new Map(), "shirt")).toBe(medium);
        expect(stickerTarget(open, new Set([medium.key]), new Map([[medium.key, ["C"]]]), "shirt")).toBe(small);
        expect([oud, small].map(stickerConfirms)).toEqual([true, false]);
    });

    it("counts a line confirmed by its sticker as scanned", () => {
        const stickers = new Set(["oud"]);
        const open = packLines({ items: [item({ name: "Oud", product_id: "oud" })] }, new Map(), stickers, stickers);
        expect(packVerifiedBy(open, new Set())).toBe("barcode");
        expect(packVerifiedBy(open, new Set([open[0].key]))).toBe("photo");
    });

    it("sees the same number typed another way", () => {
        expect(serialTaken("sn 1-a", new Map([[phone.key, ["SN1A"]]]))).toBe(true);
        expect(serialTaken("SN2", new Map([[phone.key, ["SN1A"]]]))).toBe(false);
    });

    it("starts from the numbers already on the order and writes one list per product", () => {
        const open = packLines(
            { items: [item({ name: "Phone", product_id: "phone" }), item({ name: "Phone", product_id: "phone", is_open_box: true })] },
            new Map(),
            new Set(["phone"]),
        );
        const saved = ["A", "B"].map((serial) => ({ order_id: "o", product_id: "phone", variant_id: null, serial, added_at: "" }));
        const start = startSerials(open, saved);
        expect(open.map((l) => start.get(l.key))).toEqual([["A"], ["B"]]);
        expect(serialWrites(open, start)).toEqual([{ productId: "phone", variantId: null, serials: ["A", "B"] }]);
    });
});
