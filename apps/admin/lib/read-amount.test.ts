import { describe, expect, it } from "vitest";
import { readAmount, typedAmount } from "./read-amount";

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
