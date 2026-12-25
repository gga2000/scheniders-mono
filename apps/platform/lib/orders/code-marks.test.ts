import { describe, expect, it } from "vitest";
import type { Order } from "@/types/order";
import { ANY_CODE, codeMarksById, narrowToCode, pickedCodeName, summarizeCodes, type CodeMark } from "./code-marks";
import { ar } from "@/lib/i18n-order-codes";
import { commissionLine } from "./code-mark-line";

const mark = (order_id: string, over: Partial<CodeMark> = {}): CodeMark => ({
    order_id, code_id: "c1", code: "SARA10", label: null, kind: "code", batch_id: null,
    partner_id: "p1", partner_name: "سارة", outcome: "open", own_order: false, commission: 2000, ...over,
});
const rows = ["1", "2", "3", "4", "5", "6"].map((id) => ({ id }) as Order);
const marks = codeMarksById([
    mark("1"),
    mark("2", { code_id: "c2", code: "X9K2", label: "ستوري", kind: "link" }),
    mark("3", { code_id: "b1", code: "GIFT-1", label: "كارت العلبة", batch_id: "B", partner_id: null, partner_name: null, commission: null }),
    mark("4", { code_id: "b2", code: "GIFT-2", label: "كارت العلبة", batch_id: "B", partner_id: null, partner_name: null, commission: null }),
    mark("not-in-view"),
]);
const ids = (pick?: string) => narrowToCode(rows, pick, marks).map((o) => o.id);

describe("orders by code or creator", () => {
    it("keeps every order with no pick, and the very same list", () => {
        expect(narrowToCode(rows, undefined, marks)).toBe(rows);
    });

    it("narrows to a creator, one code, a batch, or any code", () => {
        expect(ids("partner:p1")).toEqual(["1", "2"]);
        expect(ids("code:c2")).toEqual(["2"]);
        expect(ids("batch:B")).toEqual(["3", "4"]);
        expect(ids(ANY_CODE)).toEqual(["1", "2", "3", "4"]);
        expect(ids("partner:null")).toEqual([]);
    });

    it("each count is the length of the list it opens", () => {
        const summary = summarizeCodes(rows, marks);
        expect(summary.total).toBe(rows.length);
        expect(summary.withCode).toBe(ids(ANY_CODE).length);
        for (const choice of [...summary.partners, ...summary.codes]) expect(ids(choice.key)).toHaveLength(choice.orders);
        expect(summary.codes.map((c) => c.name)).toEqual(["كارت العلبة", "SARA10", "ستوري"]);
    });

    it("names a pick even when the view has none of its orders", () => {
        expect(pickedCodeName("partner:p1", marks)).toBe("سارة");
        expect(pickedCodeName("batch:B", marks)).toBe("كارت العلبة");
        expect(pickedCodeName("code:gone", marks)).toBeNull();
    });
});

describe("what the creator gets, in words", () => {
    const t = (key: string, vars?: Record<string, string | number>) => (ar[key] ?? key).replace("{amount}", String(vars?.amount));
    it("says it by how the order ended", () => {
        expect(commissionLine(mark("1"), t)).toBe("عمولة 2,000 لما يوصل");
        expect(commissionLine(mark("1", { outcome: "returned", commission: 0 }), t)).toBe("بلا عمولة، الطلب رجع");
        expect(commissionLine(mark("1", { own_order: true, commission: 0 }), t)).toBe("طلبه لنفسه، بلا عمولة");
    });
    it("says nothing where there is no creator, or no right to see the money", () => {
        expect(commissionLine(mark("1", { partner_id: null, commission: null }), t)).toBeNull();
    });
});
