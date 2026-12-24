import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { primeContactsSchema } from "./contacts";

const one = (phone: string, name = "الفرع") => primeContactsSchema.safeParse({ contacts: [{ name, phone }], message: null });

describe("primeContactsSchema", () => {
    it("keeps an Iraqi mobile in one form however it was typed, and a landline as digits", () => {
        expect(one("+964 770 123 4567").data?.contacts[0].phone).toBe("07701234567");
        expect(one("٠٧٧٠١٢٣٤٥٦٧").data?.contacts[0].phone).toBe("07701234567");
        expect(one("066 123 4567").data?.contacts[0].phone).toBe("0661234567");
    });

    it("refuses words, short numbers, an empty name and more than six numbers", () => {
        expect(one("اتصل بينا").success).toBe(false);
        expect(one("1234").success).toBe(false);
        expect(one("07701234567", " ").success).toBe(false);
        expect(primeContactsSchema.safeParse({ contacts: Array(7).fill({ name: "a", phone: "07701234567" }), message: null }).success).toBe(false);
    });
});
