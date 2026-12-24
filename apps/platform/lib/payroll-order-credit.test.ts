import { describe, expect, it } from "vitest";
import { lastTouchedBy } from "./payroll-order-credit";

const roster = [
    { id: "u1", email: "a@x.iq", display_name: "Ahmed" },
    { id: "u2", email: "n@x.iq", display_name: null },
    { id: "u3", email: "s1@x.iq", display_name: "Sara" },
    { id: "u4", email: "s2@x.iq", display_name: "Sara" },
];
const change = (order_id: string, changed_by: string | null, from_status: string | null = "new") => ({ order_id, changed_by, from_status });

describe("lastTouchedBy (PT-4: read the whole status history)", () => {
    it("credits the last member who moved the order, by name or email", () => {
        const touched = lastTouchedBy([change("o1", "n@x.iq"), change("o1", "Ahmed "), change("o2", "n@x.iq")], roster);
        expect([...touched]).toEqual([["o1", "u1"], ["o2", "u2"]]);
    });

    it("a system change does not take the credit away, and creating an order gives none", () => {
        const touched = lastTouchedBy([change("o1", "Ahmed"), change("o1", "System"), change("o1", null), change("o2", "Ahmed", null)], roster);
        expect([...touched]).toEqual([["o1", "u1"]]);
    });

    it("a name two members share credits neither", () => {
        expect(lastTouchedBy([change("o1", "Sara")], roster).size).toBe(0);
    });
});
