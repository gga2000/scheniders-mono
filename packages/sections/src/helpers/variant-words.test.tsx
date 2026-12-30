// @vitest-environment jsdom
// The name of a bought variant: which of its values is the size.

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { cutVariant, VariantWords } from "./variant-words";

afterEach(cleanup);

describe("cutVariant", () => {
  it.each([
    ["بني / 41", "بني", "41"],
    ["41.5 / Black", "Black", "41.5"],
    ["أسود / 36-37", "أسود", "36-37"],
    ["ڕەش / ٤١", "ڕەش", "٤١"],
    ["White / M", "White", "M"],
    ["White / 3XL", "White", "3XL"],
    ["White / S/M", "White", "S/M"],
    ["أسود / جلد / 42", "أسود / جلد", "42"],
  ])("finds the size in %s", (name, rest, size) => {
    expect(cutVariant(name)).toEqual({ rest, size });
  });

  it("leaves what is not a size of clothes or shoes in words", () => {
    expect(cutVariant("أحمر")).toEqual({ rest: "أحمر", size: "" });
    expect(cutVariant("100ml / 21K")).toEqual({ rest: "100ml / 21K", size: "" });
    expect(cutVariant("2024")).toEqual({ rest: "2024", size: "" });
  });

  it("knows a size that stands alone", () => {
    expect(cutVariant("41")).toEqual({ rest: "", size: "41" });
  });
});

describe("VariantWords", () => {
  it("reads as the variant's own name, and marks the size", () => {
    const { container } = render(<VariantWords name="بني / 41" before=" · " />);
    expect(container.textContent).toBe(" · بني / 41");
    expect(container.querySelector("[data-variant-size]")?.textContent).toBe("41");
  });

  it("prints no mark for a size it did not find", () => {
    const { container } = render(<VariantWords name="أحمر" />);
    expect(container.textContent).toBe("أحمر");
    expect(container.querySelector("[data-variant-size]")).toBeNull();
  });
});
