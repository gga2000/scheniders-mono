import { describe, expect, it } from "vitest";
import { firstPrice, offerOf, offerPrice, offerProducts, offerSittings, offersToShow, startOfferPhotoBody, type OfferPicture } from "./offers";
import { toShelfProduct, type ShelfProduct } from "./shelf";

const product = (id: string, price: number, over: Partial<ShelfProduct> = {}): ShelfProduct => ({
    ...toShelfProduct({ id, name: id, short_name: null, sku: null, barcode: null, image_url: `${id}.jpg`, gallery_urls: [], price, box_slots: null, product_images: [], product_variants: [] }),
    ...over,
});
const offer = { id: "o1", product_ids: ["a", "b"], kind: "percent" as const, value: 10 };

describe("the store's offers a picture can show", () => {
    it("are those switched on, of two or three products; what cannot be read is left out", () => {
        const bundles = [offer, { ...offer, id: "off", enabled: false }, { ...offer, id: "one", product_ids: ["a"] }, { ...offer, id: "four", product_ids: ["a", "b", "c", "d"] }, { ...offer, id: "shown", image_url: "x.jpg", title: "سوا" }, null, "x"];
        expect(offersToShow(bundles)).toEqual([{ ...offer, image_url: undefined }, { ...offer, id: "shown", image_url: "x.jpg" }]);
        expect(offersToShow(undefined)).toEqual([]);
    });

    it("need all their products on the shelf, sold without sizes and not as a box", () => {
        const shelf = (...products: ShelfProduct[]) => new Map(products.map((one) => [one.id, one]));
        const [a, b] = [product("a", 35_000), product("b", 18_000)];
        expect(offerProducts(["b", "a"], shelf(a, b))).toEqual([b, a]);
        expect(offerProducts(["a", "b"], shelf(a))).toBeNull();
        expect(offerProducts(["a", "b"], shelf(a, { ...b, hasSizes: true }))).toBeNull();
        expect(offerProducts(["a", "b"], shelf(a, { ...b, isBox: true }))).toBeNull();
    });

    it("cost what the store asks for them", () => {
        const products = [product("a", 35_000), product("b", 18_000)];
        expect(offerPrice({ ...offer, kind: "fixed", value: 8_000 }, products)).toEqual({ apart: 53_000, together: 45_000 });
        expect(offerPrice(offer, products).together).toBeLessThan(53_000);
    });

    it("are found by their products in any order, never by a part of them", () => {
        expect(offerOf([offer], ["b", "a"])).toBe(offer);
        expect(offerOf([offer], ["a"])).toBeNull();
        expect(offerOf([offer], ["a", "b", "c"])).toBeNull();
    });

    it("begin a tenth cheaper in whole thousands, but never for free", () => {
        expect(firstPrice(53_000)).toBe(47_000);
        expect(firstPrice(10_000)).toBe(9_000);
        expect(firstPrice(3_000)).toBe(3_000);
    });
});

describe("the tries of an offer's picture", () => {
    const row = (id: string, set: string, over: Partial<OfferPicture> = {}): OfferPicture => ({ id, set_id: set, status: "ready", result_url: `${id}.jpg`, failure: null, created_at: "2026-12-30T10:00:00Z", productIds: ["a", "b"], photos: ["a.jpg", "b.jpg"], ...over });

    it("stay together by their sitting, the one to choose from first", () => {
        const sittings = offerSittings([row("w", "s2", { status: "working", result_url: null }), row("late", "s1", { status: "working", result_url: null }), row("two", "s1"), row("one", "s1"), row("f", "s3", { status: "failed", result_url: null, failure: "refused" })]);
        expect(sittings.map(({ id, state }) => [id, state])).toEqual([["s1", "ready"], ["s2", "working"], ["s3", "failed"]]);
        expect(sittings[0]).toMatchObject({ newest: "late", working: true, failure: null, ready: [{ id: "two", url: "two.jpg" }, { id: "one", url: "one.jpg" }] });
        expect(sittings[2].failure).toBe("refused");
    });
});

it("is asked for with two or three products, in a place that can be picked", () => {
    const id = "33333333-3333-4333-8333-333333333333";
    const one = { productId: id, photoUrl: "https://shop.test/a.jpg" };
    const body = { id, setId: id, products: [one, one] };
    expect(startOfferPhotoBody.safeParse({ ...body, place: "stone" }).success).toBe(true);
    for (const broken of [{ ...body, products: [one] }, { ...body, products: [one, one, one, one] }, { ...body, place: "side" }, { ...body, fix: "price" }]) expect(startOfferPhotoBody.safeParse(broken).success).toBe(false);
});
