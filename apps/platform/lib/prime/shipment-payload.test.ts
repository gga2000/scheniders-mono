import { describe, expect, it } from "vitest";
import { buildPrimeShipment, primeAddress, primeUpdateFields } from "./shipment-payload";
import { primeShipmentHash } from "./shipment-hash";
import { primePhone, primePhoneDigits } from "./phone";
import { PRIME_LIMITS } from "./client";
import type { CourierSheetOrder } from "@/lib/shipping/courier-sheets";

const merchant = { merchantLoginId: "kut_store", shopId: 5510 };

const order = (extra: Partial<CourierSheetOrder> = {}): CourierSheetOrder => ({
    order_id: "12603020",
    customer_name: "Zahraa",
    phone: "+9647701234567",
    secondary_phone: "",
    city: "",
    governorate_code: "BAS",
    validated_governorate_code: undefined,
    address_details: "Ashar, near the corniche",
    items: [{ name: "Envoy", quantity: 2, price: 25000 }] as CourierSheetOrder["items"],
    notes: "Call before",
    price: 50000,
    delivery_fee: 5000,
    discount_amount: 0,
    payment_status: "cod",
    is_return: false,
    is_replacement: false,
    ...extra,
});

describe("primePhone", () => {
    it.each([
        ["+9647701234567", "07701234567"],
        ["9647701234567", "07701234567"],
        ["07701234567", "07701234567"],
        ["770 123 4567", "07701234567"],
    ])("%s → %s", (input, expected) => expect(primePhone(input)).toBe(expected));

    it.each(["", "12345", "0612345678", null, undefined])("rejects %s", (input) => expect(primePhone(input)).toBeNull());

    it("counts digits the way staff write the number, for «10 digits · Prime needs 11»", () => {
        expect(primePhoneDigits("0770123456")).toBe(10);
        expect(primePhoneDigits("+9647701234567")).toBe(11);
        expect(primePhoneDigits("077012345678")).toBe(12);
        expect(primePhoneDigits("")).toBe(0);
    });
});

describe("buildPrimeShipment", () => {
    it("sends what the label and the Excel file send: receipt, COD, pieces, notes, products", () => {
        const result = buildPrimeShipment(order(), merchant);
        expect(result).toEqual({
            ok: true,
            payload: {
                merchantLoginId: "kut_store",
                senderId: 5510,
                custReceiptNoOri: "12603020",
                senderSystemCaseIdWithCharacters: "12603020",
                senderSystemCaseId: 12603020,
                receiverName: "Zahraa",
                receiverHp1: "07701234567",
                state: "BAS",
                locationDetails: "Ashar, near the corniche",
                receiptAmtIqd: 55000,
                qty: 2,
                productInfo: "Envoy",
                rmk: "Call before",
                haveReturnItems: "N",
            },
        });
    });

    it("strips the CHK- prefix from the receipt number like the label does, and keeps the full id alongside", () => {
        const result = buildPrimeShipment(order({ order_id: "CHK-4261102017" }), merchant);
        expect(result.ok && result.payload.custReceiptNoOri).toBe("4261102017");
        expect(result.ok && result.payload.senderSystemCaseIdWithCharacters).toBe("CHK-4261102017");
        // Prime's numeric id column only takes a plain number.
        expect(result.ok && "senderSystemCaseId" in result.payload).toBe(false);
    });

    it("gives the driver the city with the street details, unless the details already name it", () => {
        expect(primeAddress({ city: "بابل", address_details: "الحله - نادر الاولى" })).toBe("بابل - الحله - نادر الاولى");
        expect(primeAddress({ city: "كربلاء", address_details: "كربلاء / الحر / مجمع اللؤلؤة" })).toBe("كربلاء / الحر / مجمع اللؤلؤة");
        expect(primeAddress({ city: "بغداد", address_details: "" })).toBe("بغداد");
        expect(primeAddress({ city: "", address_details: "حي الجامعة" })).toBe("حي الجامعة");
        const result = buildPrimeShipment(order({ city: "البصرة" }), merchant);
        expect(result.ok && result.payload.locationDetails).toBe("البصرة - Ashar, near the corniche");
    });

    it("cuts text to what Prime's columns hold, since a longer value is refused without a message", () => {
        const result = buildPrimeShipment(
            order({ customer_name: "ن".repeat(140), address_details: "ع".repeat(700), notes: "م".repeat(700), items: [{ name: "ع".repeat(700), quantity: 1, price: 1 }] as CourierSheetOrder["items"] }),
            merchant,
        );
        expect(result.ok && result.payload.receiverName).toHaveLength(PRIME_LIMITS.receiverName);
        expect(result.ok && result.payload.locationDetails).toHaveLength(PRIME_LIMITS.locationDetails);
        expect(result.ok && result.payload.rmk).toHaveLength(PRIME_LIMITS.rmk);
        expect(result.ok && result.payload.productInfo.length).toBeLessThanOrEqual(PRIME_LIMITS.productInfo);
    });

    it("a receipt number Prime cannot store, or an amount outside its range, stays on the Excel file", () => {
        expect(buildPrimeShipment(order({ order_id: "9".repeat(41) }), merchant)).toEqual({ ok: false, reason: "bad_receipt" });
        expect(buildPrimeShipment(order({ price: 6_000_000 }), merchant)).toEqual({ ok: false, reason: "amount_out_of_range" });
    });

    it("prepaid: collects nothing, declares the goods value and tells the courier", () => {
        const result = buildPrimeShipment(order({ payment_status: "prepaid" }), merchant);
        expect(result.ok && result.payload).toMatchObject({ receiptAmtIqd: 0, undeclaredShipmentValue: 50000 });
        expect(result.ok && result.payload.rmk).toContain("طلب مدفوع مسبقا");
    });

    it("an order in two boxes stays one case and its note tells the driver to collect both", () => {
        const result = buildPrimeShipment(order({ parcel_count: 2, notes: "Call before" }), merchant);
        expect(result.ok && result.payload.rmk).toBe("طردين بنفس الوصل - Call before");
        expect(result.ok && result.payload.qty).toBe(2);
        const three = buildPrimeShipment(order({ parcel_count: 3, notes: "" }), merchant);
        expect(three.ok && three.payload.rmk).toBe("3 طرود بنفس الوصل");
        const one = buildPrimeShipment(order({ parcel_count: 1, notes: "Call before" }), merchant);
        expect(one.ok && one.payload.rmk).toBe("Call before");
    });

    it("prepaid with no goods value cannot go through the API", () => {
        expect(buildPrimeShipment(order({ payment_status: "paid", price: 0, items: [{ name: "Gift", quantity: 1, price: 0 }] as CourierSheetOrder["items"] }), merchant)).toEqual({ ok: false, reason: "no_value" });
    });

    it("adds a valid second phone, drops an invalid or repeated one", () => {
        const two = buildPrimeShipment(order({ secondary_phone: "07801112222" }), merchant);
        expect(two.ok && two.payload.receiverHp2).toBe("07801112222");
        const bad = buildPrimeShipment(order({ secondary_phone: "123" }), merchant);
        expect(bad.ok && "receiverHp2" in bad.payload).toBe(false);
        const same = buildPrimeShipment(order({ secondary_phone: "+9647701234567" }), merchant);
        expect(same.ok && "receiverHp2" in same.payload).toBe(false);
    });

    it("prefers the validated governorate and reads it from the city when the order has no code", () => {
        const validated = buildPrimeShipment(order({ governorate_code: "BGD", validated_governorate_code: "KOT" }), merchant);
        expect(validated.ok && validated.payload.state).toBe("KOT");
        const fromCity = buildPrimeShipment(order({ governorate_code: undefined, city: "النجف" }), merchant);
        expect(fromCity.ok && fromCity.payload.state).toBe("NJF");
    });

    it("sends the picked district only while it belongs to the parcel's governorate", () => {
        const picked = buildPrimeShipment(order({ prime_district: { id: 41, name: "العشار", state: "BAS" } }), merchant);
        expect(picked.ok && picked.payload.district).toBe(41);
        expect(picked.ok && primeUpdateFields(picked.payload).district).toBe(41);

        const otherState = buildPrimeShipment(order({ prime_district: { id: 7, name: "المنصور", state: "BGD" } }), merchant);
        expect(otherState.ok && "district" in otherState.payload).toBe(false);
        const none = buildPrimeShipment(order({ prime_district: null }), merchant);
        expect(none.ok && "district" in none.payload).toBe(false);
        expect(none.ok && "district" in primeUpdateFields(none.payload)).toBe(false);
    });

    it.each<[string, Partial<CourierSheetOrder>, string]>([
        ["no governorate", { governorate_code: undefined, city: "" }, "no_governorate"],
        ["a phone Prime would reject", { phone: "0770123" }, "bad_phone"],
    ])("leaves %s to the Excel file", (_label, extra, reason) => {
        expect(buildPrimeShipment(order(extra), merchant)).toEqual({ ok: false, reason });
    });
});

describe("buildPrimeShipment for refunds and replacements", () => {
    it("sends a refund as 1 IQD (Prime takes no negative amount) with the money to pay leading the note, and the item coming back", () => {
        // The orders page's refund card: -36,750 refunded, 5,000 pickup fee kept → driver pays 31,750.
        const built = buildPrimeShipment(order({ order_id: "RTN-4136-1", is_return: true, price: -36750, delivery_fee: 5000 }), merchant);
        expect(built.ok).toBe(true);
        if (!built.ok) return;
        expect(built.payload.receiptAmtIqd).toBe(1);
        expect(built.payload.undeclaredShipmentValue).toBeUndefined();
        expect(built.payload.rmk).toBe("تنبيه: ادفع للزبون 31,750 د.ع · لا تستلم أي مبلغ · استلم من الزبون: Envoy - Call before");
        expect(built.payload.custReceiptNoOri).toBe("4136");
        expect(built.payload.senderSystemCaseIdWithCharacters).toBe("RTN-4136-1");
        expect(built.payload.haveReturnItems).toBe("Y");
        expect(built.payload.haveReturnItemsDesc).toBe("Envoy");
        expect(primeUpdateFields(built.payload)).toMatchObject({ receiptAmtIqd: 1, haveReturnItems: "Y", haveReturnItemsDesc: "Envoy" });
    });

    it("sends a refund paid at the store (nothing at the door) with the goods' value declared", () => {
        const built = buildPrimeShipment(order({ order_id: "RTN-4200-1", is_return: true, price: -5000, delivery_fee: 5000 }), merchant);
        expect(built.ok && built.payload.receiptAmtIqd).toBe(0);
        expect(built.ok && built.payload.undeclaredShipmentValue).toBe(5000);
    });

    const cheaperHat = order({
        order_id: "RPL-4030-1", is_replacement: true, price: -15000, delivery_fee: 0, notes: "",
        items: [{ name: "قبعة", quantity: 1, price: 10000 }] as CourierSheetOrder["items"],
    });

    it("on a swap tells the driver to take the old piece back, not the new one", () => {
        const built = buildPrimeShipment(cheaperHat, merchant, { originalOrderNumber: "4030", items: [{ name: "قميص أزرق", qty: 2 }] });
        expect(built.ok && built.payload).toMatchObject({ productInfo: "قبعة", haveReturnItems: "Y", haveReturnItemsDesc: "قميص أزرق ×2" });
        expect(built.ok && built.payload.rmk).toBe("تنبيه: ادفع للزبون 15,000 د.ع · لا تستلم أي مبلغ · استلم من الزبون: قميص أزرق ×2");
    });

    it("asks for nothing back when the customer keeps the piece", () => {
        const built = buildPrimeShipment(cheaperHat, merchant, { originalOrderNumber: "4030", items: [] });
        expect(built.ok && built.payload.haveReturnItems).toBe("N");
        expect(built.ok && built.payload.haveReturnItemsDesc).toBeUndefined();
        expect(built.ok && built.payload.rmk).not.toContain("استلم من الزبون");
    });

    it("an even swap the shop pays for declares what its lines are worth", () => {
        const built = buildPrimeShipment(order({ order_id: "RPL-5-2", is_replacement: true, price: 0, delivery_fee: 0 }), merchant);
        expect(built.ok && built.payload.receiptAmtIqd).toBe(0);
        expect(built.ok && built.payload.undeclaredShipmentValue).toBe(50000);
    });

    it.each<[string, number, number, number]>([
        ["collects the difference on a dearer new item", 10000, 5000, 15000],
        ["pays the customer on a cheaper new item (sent as 1 IQD)", -10000, 0, 1],
    ])("replacement %s", (_label, price, deliveryFee, amount) => {
        const built = buildPrimeShipment(order({ order_id: "RPL-4030-1", is_replacement: true, price, delivery_fee: deliveryFee }), merchant);
        expect(built.ok && built.payload.receiptAmtIqd).toBe(amount);
        expect(built.ok && built.payload.rmk.startsWith("تنبيه: ادفع للزبون")).toBe(amount === 1);
        expect(built.ok && built.payload.haveReturnItems).toBe("Y");
    });

    it("refuses a refund beyond Prime's amount limit", () => {
        const built = buildPrimeShipment(order({ is_return: true, price: -(PRIME_LIMITS.maxAmountIqd + 10000), delivery_fee: 0 }), merchant);
        expect(built).toEqual({ ok: false, reason: "amount_out_of_range" });
    });
});

describe("primeUpdateFields / primeShipmentHash", () => {
    const built = buildPrimeShipment(order({ secondary_phone: "07801112222" }), merchant);
    const payload = built.ok ? built.payload : null;

    it("sends update-shipment every field it replaces, and never the receipt or our ids", () => {
        expect(payload).not.toBeNull();
        if (!payload) return;
        expect(primeUpdateFields(payload)).toEqual({
            senderId: 5510,
            receiverName: "Zahraa",
            receiverHp1: "07701234567",
            receiverHp2: "07801112222",
            state: "BAS",
            locationDetails: "Ashar, near the corniche",
            receiptAmtIqd: 55000,
            qty: 2,
            productInfo: "Envoy",
            rmk: "Call before",
            haveReturnItems: "N",
        });
    });

    it("gives the same fingerprint for the same details and a new one for any change Prime would see", () => {
        if (!payload) return;
        const fields = primeUpdateFields(payload);
        expect(primeShipmentHash(fields)).toBe(primeShipmentHash({ ...fields }));
        expect(primeShipmentHash({ ...fields, receiverHp1: "07709998888" })).not.toBe(primeShipmentHash(fields));
        // An internal note is not part of the shipment, so it never makes a call.
        const internal = buildPrimeShipment({ ...order({ secondary_phone: "07801112222" }), internal_notes: "VIP" } as CourierSheetOrder, merchant);
        expect(internal.ok && primeShipmentHash(primeUpdateFields(internal.payload))).toBe(primeShipmentHash(fields));
    });
});

