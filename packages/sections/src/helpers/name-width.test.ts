import { describe, expect, it } from "vitest";
import { nameWidth } from "./name-width";

describe("a name's width", () => {
  it("counts wide letters as wide and narrow ones as narrow", () => {
    expect(nameWidth("سسسس")).toBeGreaterThan(nameWidth("دددد"));
    expect(nameWidth("اااا")).toBeLessThan(nameWidth("دددد"));
    expect(nameWidth("MWMW")).toBeGreaterThan(nameWidth("nnnn"));
    expect(nameWidth("iiii")).toBeLessThan(nameWidth("nnnn"));
    expect(nameWidth("يييي")).toBe(nameWidth("دددد"));
  });
  it("is close to what a heavy Arabic face measures", () => {
    // Estedad 900 in the browser: 4.86, 4.92 and 10.47 ems.
    expect(nameWidth("أقلام وألوان")).toBeCloseTo(4.86, 0);
    expect(nameWidth("إكسسوارات")).toBeCloseTo(4.92, 0);
    expect(Math.abs(nameWidth("دفاتر ومذكرات سنة 2027") - 10.47)).toBeLessThan(1.1);
  });
  it("is never nothing", () => {
    expect(nameWidth("")).toBe(1);
  });
});
