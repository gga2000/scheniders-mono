import { describe, expect, it } from "vitest";
import { declaresTooLarge, FORM_OVERHEAD_BYTES } from "./declared-size";

const withLength = (value?: string) =>
    new Request("http://x/", { method: "POST", headers: value === undefined ? {} : { "content-length": value }, body: "x" });

describe("declaresTooLarge", () => {
    it("is true only past the cap plus the form's room", () => {
        expect(declaresTooLarge(withLength(String(1000 + FORM_OVERHEAD_BYTES)), 1000)).toBe(false);
        expect(declaresTooLarge(withLength(String(1001 + FORM_OVERHEAD_BYTES)), 1000)).toBe(true);
    });

    it("says nothing when the length is missing or malformed: the parsed file is still checked", () => {
        expect(declaresTooLarge(new Request("http://x/", { method: "POST", body: new FormData() }), 1000)).toBe(false);
        expect(declaresTooLarge(withLength("lots"), 1000)).toBe(false);
        expect(declaresTooLarge(withLength("-5"), 1000)).toBe(false);
    });
});
