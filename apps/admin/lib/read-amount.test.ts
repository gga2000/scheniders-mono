import { describe, expect, it } from "vitest";
import { caretAfterCommas, readAmount, typedAmount, withCommas } from "./read-amount";

describe("readAmount", () => {
  it.each([
    ["35,000", 35000],
    ["35.000", 35000],
    ["1.250.000", 1250000],
    ["٣٥٬٠٠٠", 35000],
    ["۳۵۰۰۰", 35000],
    ["35000 د.ع", 35000],
    ["IQD 35000", 35000],
    ["35000.6", 35001],
    ["12.5", 13],
  ])("reads %s as %d", (cell, value) => {
    expect(readAmount(cell)).toEqual({ kind: "number", value });
  });

  it("tells an empty cell from one that is not a number", () => {
    expect(readAmount("  ")).toEqual({ kind: "empty" });
    expect(readAmount("35 الف")).toEqual({ kind: "bad" });
    expect(readAmount("-5000")).toEqual({ kind: "bad" });
    expect(readAmount("ask")).toEqual({ kind: "bad" });
  });
});

describe("typedAmount", () => {
  it("is the amount in the box, or null while there is none", () => {
    expect(typedAmount("٥٬٠٠٠")).toBe(5000);
    expect(typedAmount("0")).toBe(0);
    expect(typedAmount("")).toBeNull();
    expect(typedAmount("5,0a")).toBeNull();
  });
});

describe("withCommas", () => {
  it.each([
    ["25000", "25,000"],
    ["25,0000", "250,000"],
    ["٢٥٠٠٠", "25,000"],
    ["05", "5"],
    ["0", "0"],
    ["", ""],
    // Dots may be thousands or a slip: they stay until the box is left.
    ["1.5", "1.5"],
    ["25 الف", "25 الف"],
  ])("writes %s as %s", (typed, written) => {
    expect(withCommas(typed)).toBe(written);
  });
});

describe("caretAfterCommas", () => {
  it("keeps the cursor on its digit while commas come and go", () => {
    // 1|000 typed in front of 000: "1,000" with the cursor after the 1.
    expect(caretAfterCommas("1000", 1, "1,000")).toBe(1);
    expect(caretAfterCommas("10000", 5, "10,000")).toBe(6);
    // The 2 of 12,345 erased: 1,345 with the cursor after the 1.
    expect(caretAfterCommas("1,345", 1, "1,345")).toBe(1);
    expect(caretAfterCommas("٢٥٠٠٠", 5, "25,000")).toBe(6);
    // A leading zero that went: the cursor stands at the end, never past it.
    expect(caretAfterCommas("05", 2, "5")).toBe(1);
  });
});
