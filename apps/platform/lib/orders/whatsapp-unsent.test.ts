import { describe, expect, it } from "vitest";
import { manualConfirmMessage } from "./whatsapp-unsent";

describe("the confirmation a merchant sends by hand", () => {
    it("greets by the saved name", () => {
        expect(manualConfirmMessage({ customer_name: " علي حسن ", order_id: "4261102017" })).toMatch(/^مرحباً علي حسن، وصلنا طلبك رقم 4261102017\./);
    });

    it("greets without a name when the order was saved without one", () => {
        for (const customer_name of ["بدون اسم", "", null]) {
            expect(manualConfirmMessage({ customer_name, order_id: "7" })).toMatch(/^مرحباً، وصلنا طلبك رقم 7\./);
        }
    });
});
