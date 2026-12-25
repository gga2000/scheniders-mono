import { describe, expect, it } from "vitest";
import { letterOf } from "./letter-of";

describe("the letter a name is known by", () => {
  it("is its first, past numbers and signs", () => {
    expect(letterOf("كليجة بالتمر")).toBe("ك");
    expect(letterOf("5 كيلو رز")).toBe("ك");
    expect(letterOf("rose")).toBe("R");
  });
  it("is not the Arabic article's, unless that is the word", () => {
    expect(letterOf("الحلاوة")).toBe("ح");
    expect(letterOf("الف")).toBe("ا");
  });
  it("is the first figure of a name with no letters", () => {
    expect(letterOf("2026")).toBe("2");
    expect(letterOf("!")).toBe("");
  });
});
