import { describe, expect, it } from "vitest";
import { readAnswer, SHOP_REFUSALS } from "./answers";

describe("what the page hears back", () => {
  it("knows done, and each reason it was not", () => {
    expect(readAnswer(200, { ok: true })).toBe("ok");
    for (const reason of SHOP_REFUSALS) expect(readAnswer(200, { ok: false, reason })).toBe(reason);
  });

  it("knows too many from trouble", () => {
    expect(readAnswer(429, null)).toBe("busy");
    expect(readAnswer(500, null)).toBe("failed");
    expect(readAnswer(200, null)).toBe("failed");
    expect(readAnswer(200, { ok: false, reason: "new to this page" })).toBe("failed");
  });
});
