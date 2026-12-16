import { describe, expect, it } from "vitest";
import { primeReasonIsUnknownCode, primeReasonLabel } from "./reasons";

describe("primeReasonLabel", () => {
    it("gives Prime's words for its codes", () => {
        expect(primeReasonLabel("CLS")).toBe("الهاتف مغلق");
        expect(primeReasonLabel(" NO_ANSWER ")).toBe("لم يرد");
    });

    it("names the postpone codes Prime sends but does not list", () => {
        expect(primeReasonLabel("CUST_NOT_AVAILABLE")).toBe("الزبون غير متواجد");
        expect(primeReasonLabel("CUST_REFUSED")).toBe("الزبون رفض الاستلام");
    });

    it("keeps text Prime sent that is not a code", () => {
        expect(primeReasonLabel("الزبون مسافر")).toBe("الزبون مسافر");
        expect(primeReasonLabel("NEW_CODE")).toBe("NEW_CODE");
    });
});

describe("primeReasonIsUnknownCode", () => {
    it("is true only for a code with no label", () => {
        expect(primeReasonIsUnknownCode("ST_NOT_AVAILABLE")).toBe(true);
        expect(primeReasonIsUnknownCode("CLS")).toBe(false);
        expect(primeReasonIsUnknownCode("الزبون مسافر")).toBe(false);
    });
});
