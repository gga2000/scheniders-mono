import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: () => ({}) }));

import { mapOrderToWaseet, readWaseetJson, WASEET_REFUND_REFUSED } from "./waseet-api";
import type { Order } from "@/types/order";
import type { WaseetCityMapping } from "@/types/waseet";

describe("readWaseetJson", () => {
    it("parses a normal JSON reply", async () => {
        const res = new Response(JSON.stringify({ status: true, data: [1] }), { headers: { "content-type": "application/json" } });
        await expect(readWaseetJson(res)).resolves.toEqual({ status: true, data: [1] });
    });

    it("names an HTML page instead of a JSON syntax error", async () => {
        const res = new Response("<html>502 Bad Gateway</html>", { status: 502, headers: { "content-type": "text/html" } });
        await expect(readWaseetJson(res)).rejects.toThrow("Al-Waseet sent a non-JSON reply (HTTP 502, text/html)");
    });
});

describe("mapOrderToWaseet: the cash at the door", () => {
    const mappings: WaseetCityMapping[] = [{
        id: "m1",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
        governorate_code: "BGD",
        governorate_name_ar: "بغداد",
        waseet_city_id: 1,
        waseet_city_name: "Baghdad",
        waseet_default_region_id: 10,
        waseet_default_region_name: "Karrada",
        is_active: true,
    }];
    const order = (over: Partial<Order>): Order => ({
        id: "00000000-0000-4000-8000-000000004030",
        created_at: "2026-11-20T10:00:00.000Z",
        order_id: "4030",
        customer_name: "زبون تجريبي",
        phone: "07702770786",
        city: "بغداد",
        governorate_code: "BGD",
        address_details: "الكرادة",
        items: [{ name: "قلم", quantity: 1, price: 3_000 }],
        price: 3_000,
        delivery_fee: 5_000,
        discount_amount: 0,
        status: "confirmed",
        priority: "normal",
        payment_status: "cod",
        is_return: false,
        is_replacement: false,
        is_archived: false,
        source: "manual",
        ...over,
    }) as Order;

    it("takes a gift its sender pays for, with nothing to collect (audit OR-13)", () => {
        expect(mapOrderToWaseet(order({ is_gift: true, payer: "sender" }), mappings, 1).data).toMatchObject({ price: 0 });
    });

    it("asks the courier to collect price + delivery on a sale", () => {
        const mapped = mapOrderToWaseet(order({}), mappings, 1);
        expect(mapped.success).toBe(true);
        expect(mapped.data).toMatchObject({ price: 8_000, replacement: 0 });
    });

    it("refuses a refund, which would have asked the customer for money (signed refund)", () => {
        // Items 3,000 back, 5,000 fee kept: price + fee read 2,000 to collect.
        const mapped = mapOrderToWaseet(order({ order_id: "RTN-4030-1", is_return: true, price: -3_000 }), mappings, 1);
        expect(mapped.success).toBe(false);
        expect(mapped.data).toBeUndefined();
        expect(mapped.errors).toEqual([WASEET_REFUND_REFUSED]);
    });

    it("refuses an older refund row with a positive price too (it read 49,750 to collect)", () => {
        const mapped = mapOrderToWaseet(order({ order_id: "RTN-4031-1", is_return: true, price: 44_750 }), mappings, 1);
        expect(mapped.success).toBe(false);
        expect(mapped.errors).toEqual([WASEET_REFUND_REFUSED]);
    });

    it("says why in the merchant's Arabic", () => {
        expect(WASEET_REFUND_REFUSED).toMatch(/استرجاع/);
        expect(WASEET_REFUND_REFUSED).toMatch(/ما يكدر/);
        expect(WASEET_REFUND_REFUSED).toMatch(/للزبون/);
        expect(WASEET_REFUND_REFUSED).toContain("دزّه ويا برايم أو رجّع المبلغ للزبون بنفسك.");
    });
});
