import { describe, expect, it } from "vitest";
import { orderCatalogue, withVoiceLines } from "@/lib/orders/order-catalogue";
import { isEmptyVoiceOrder, numberedForBrowser, parseVoiceOrder, type VoiceOrder } from "./order-from-voice";

describe("parseVoiceOrder", () => {
    it("takes a clean reply as is", () => {
        expect(parseVoiceOrder(JSON.stringify({
            customer_name: " حيدر كاظم ",
            phone: "07701234567",
            secondary_phone: "",
            city: "بغداد",
            address: "الكرادة قرب جامع الأورفلي",
            notes: "قطعتين، اتصلوا بعد العصر",
        }))).toEqual({
            customer_name: "حيدر كاظم",
            phone: "07701234567",
            secondary_phone: "",
            city: "بغداد",
            address: "الكرادة قرب جامع الأورفلي",
            notes: "قطعتين، اتصلوا بعد العصر",
            internal_notes: "",
            payment: "",
            delivery: "",
            source: "",
            items: [],
        });
    });

    it("normalises spoken phones to the stored form", () => {
        const order = parseVoiceOrder(JSON.stringify({ phone: "٠٧٧٠ ١٢٣ ٤٥٦٧", secondary_phone: "+964 780 111 2222" }));
        expect(order.phone).toBe("07701234567");
        expect(order.secondary_phone).toBe("07801112222");
    });

    it("keeps only a governorate the form offers", () => {
        expect(parseVoiceOrder(JSON.stringify({ city: "البصرة" })).city).toBe("البصرة");
        expect(parseVoiceOrder(JSON.stringify({ city: "لندن" })).city).toBe("");
    });

    it("empties missing and wrong-typed fields", () => {
        expect(parseVoiceOrder(JSON.stringify({ customer_name: 7, notes: null, items: "two shirts" }))).toEqual({
            customer_name: "", phone: "", secondary_phone: "", city: "", address: "", notes: "",
            internal_notes: "", payment: "", delivery: "", source: "", items: [],
        });
        expect(isEmptyVoiceOrder(parseVoiceOrder("[]"))).toBe(true);
    });

    it("keeps payment, delivery time and source only as the form offers them", () => {
        const said = (reply: object) => parseVoiceOrder(JSON.stringify(reply));
        expect(said({ payment: "prepaid", delivery: "evening", source: "tiktok" })).toMatchObject({ payment: "prepaid", delivery: "evening", source: "tiktok" });
        expect(said({ delivery: "6:30" }).delivery).toBe("06:30");
        expect(said({ delivery: "18:00" }).delivery).toBe("18:00");
        expect(said({ payment: "card", delivery: "tomorrow", source: "telegram" })).toMatchObject({ payment: "", delivery: "", source: "" });
    });

    it("keeps products that are lines of the list sent, once each, 1 to 99 pieces", () => {
        const items = parseVoiceOrder(JSON.stringify({
            items: [{ ref: 2, quantity: 2 }, { ref: 2, quantity: 1 }, { ref: 3, quantity: 0 }, { ref: 9, quantity: 1 }, { ref: 1, quantity: 500 }, { ref: "1" }],
        }), 3).items;
        expect(items).toEqual([{ ref: 2, quantity: 3 }, { ref: 3, quantity: 1 }, { ref: 1, quantity: 99 }]);
    });

    it("keeps no quantity for a product said without a number, so the form keeps its own (audit E-08)", () => {
        const items = parseVoiceOrder(JSON.stringify({
            items: [{ ref: 1, quantity: null }, { ref: 2, quantity: null }, { ref: 2, quantity: 2 }, { ref: 3, quantity: "lots" }, { ref: 3 }],
        }), 3).items;
        expect(items).toEqual([{ ref: 1, quantity: null }, { ref: 2, quantity: 2 }, { ref: 3, quantity: null }]);
    });

    it("takes no products when no list was sent", () => {
        expect(parseVoiceOrder(JSON.stringify({ items: [{ ref: 1, quantity: 1 }] })).items).toEqual([]);
    });

    /**
     * A product said without a quantity is read with none (audit E-08), and
     * is one piece once it goes into an order that does not have it yet.
     */
    it("counts one piece of a product said without a quantity", () => {
        const items = parseVoiceOrder(JSON.stringify({ items: [{ ref: 1 }, { ref: 2, quantity: "two" }] }), 2).items;
        expect(items).toEqual([{ ref: 1, quantity: null }, { ref: 2, quantity: null }]);
        const catalogue = orderCatalogue([
            { id: "a", name: "عطر", price: 1000, is_archived: false, is_supply: false },
            { id: "b", name: "كاب", price: 8000, is_archived: false, is_supply: false },
        ]);
        expect(withVoiceLines(catalogue, items, []).items.map((line) => [line.product_id, line.quantity])).toEqual([["a", 1], ["b", 1]]);
    });

    it("keeps a phone heard a digit short as its digits, never padded, so the form can say what is wrong", () => {
        expect(parseVoiceOrder(JSON.stringify({ phone: "٠٧٧٠ ٠٠٠ ٠٠٣" })).phone).toBe("0770000003");
        expect(parseVoiceOrder(JSON.stringify({ phone: "0770 000 003" })).phone).toBe("0770000003");
    });

    it("throws on a reply that is not JSON", () => {
        expect(() => parseVoiceOrder("sorry, I could not hear")).toThrow();
    });
});

describe("numberedForBrowser", () => {
    const catalogue = orderCatalogue([
        { id: "a", name: "عطر", price: 1000, is_archived: false, is_supply: false },
        { id: "b", name: "كاب", price: 8000, is_archived: false, is_supply: false },
        { id: "c", name: "حقيبة", price: 20000, is_archived: false, is_supply: false },
    ]);
    const heard = (notes: string): VoiceOrder => ({
        ...parseVoiceOrder("{}"),
        notes,
        items: [{ ref: 1, quantity: 2 }, { ref: 2, quantity: null }, { ref: 3, quantity: 3 }],
    });

    it("puts products the browser's list lacks on a line of their own, after a label, below what was said for the notes", () => {
        const order = numberedForBrowser(heard("اتصل قبل "), catalogue, ["عطر"]);
        expect(order.items).toEqual([{ ref: 1, quantity: 2 }]);
        expect(order.notes).toBe("اتصل قبل\nمنتجات انسمعت: كاب، حقيبة × 3");
        // With no notes said, the line is the notes.
        expect(numberedForBrowser(heard(""), catalogue, []).notes).toBe("منتجات انسمعت: عطر × 2، كاب، حقيبة × 3");
    });

    it("leaves the notes as said when the browser's list has every product heard", () => {
        const order = numberedForBrowser(heard("اتصل قبل"), catalogue, ["حقيبة", "كاب", "عطر"]);
        expect(order.items).toEqual([{ ref: 3, quantity: 2 }, { ref: 2, quantity: null }, { ref: 1, quantity: 3 }]);
        expect(order.notes).toBe("اتصل قبل");
    });
});
