import { describe, expect, it } from "vitest";
import { fitName } from "./name-fit";

describe("a large name", () => {
  it("stays on one line while it is short", () => {
    expect(fitName("دفاتر").lines).toBe(1);
    expect(fitName("أقلام وألوان").lines).toBe(1);
  });
  it("goes on two lines when it is long, sized for the longer one", () => {
    const long = fitName("دفاتر ومذكرات سنة 2027");
    expect(long.lines).toBe(2);
    expect(long.ems).toBe(fitName("دفاتر ومذكرات").ems);
  });
  it("keeps one long word whole, and smaller", () => {
    const word = fitName("بالإلكترونياتوالاكسسوارات");
    expect(word.lines).toBe(1);
    expect(word.ems).toBeGreaterThan(fitName("دفاتر").ems);
  });
});
