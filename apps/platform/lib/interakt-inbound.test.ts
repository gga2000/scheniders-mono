import { describe, expect, it } from "vitest";
import { acceptsDiscount, extractCallbackData, extractPhone, extractResponseText, isCustomerInteraction, matchResponse, parseInteraktInbound, wantsRedelivery } from "./interakt-inbound";

describe("Interakt inbound payload", () => {
    it("reads a button tap with its order id and phone", () => {
        const p = parseInteraktInbound({
            type: "message_received",
            data: {
                customer: { phone_number: "7801234567", country_code: "+964" },
                message: { button_reply: { title: " تأكيد ✅ " }, context: { callback_data: "order-1" } },
            },
        });
        expect(extractResponseText(p.data)).toBe("تأكيد ✅");
        expect(matchResponse("تأكيد ✅")).toBe("confirmed");
        expect(matchResponse("تأكيد الطلب")).toBe("confirmed");
        expect(extractCallbackData(p.data)).toBe("order-1");
        expect(extractPhone(p.data)).toBe("9647801234567");
    });

    it("treats a field of the wrong type as missing instead of failing", () => {
        const p = parseInteraktInbound({ type: 5, data: { message: { text: 42, button_text: "إلغاء" }, customer: "x" } });
        expect(p.type).toBeUndefined();
        expect(extractResponseText(p.data)).toBe("إلغاء");
        expect(matchResponse("إلغاء")).toBe("cancelled");
        expect(matchResponse("إلغاء الطلب")).toBe("cancelled");
        expect(matchResponse("الغاء تأكيد الطلب")).toBe("cancelled");
        expect(extractPhone(p.data)).toBeNull();
    });

    it("tells the offer's yes and the redelivery ask from other presses", () => {
        expect(acceptsDiscount("تأكيد بالخصم ✅")).toBe(true);
        expect(acceptsDiscount("تأكيد ✅")).toBe(false);
        expect(wantsRedelivery("أعيدوا التوصيل")).toBe(true);
        expect(wantsRedelivery("تأكيد")).toBe(false);
        expect(isCustomerInteraction("message_api_clicked")).toBe(true);
        expect(isCustomerInteraction("message_api_delivered")).toBe(false);
    });

    it("reads a non-object body as empty", () => {
        expect(parseInteraktInbound(null)).toEqual({});
        expect(parseInteraktInbound("hi")).toEqual({});
        expect(matchResponse("شكرا")).toBeNull();
    });
});
