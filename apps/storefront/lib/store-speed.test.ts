import { describe, expect, it } from "vitest";
import { phoneOf, speedPageOf, speedStep } from "./store-speed";

describe("store speed counts", () => {
  it("files a wait under the end of its time step", () => {
    expect([1, 100, 101, 5000, 5001, 9800, 10001, 60000].map(speedStep)).toEqual([
      100, 100, 200, 5000, 5500, 10000, 15000, 60000,
    ]);
  });
  it("names pages and phones from short fixed lists", () => {
    expect(["product", "checkout_success", "about"].map(speedPageOf)).toEqual(["product", "other", "other"]);
    expect(phoneOf("Mozilla/5.0 (Linux; Android 13) Chrome/120.0 Mobile")).toBe("android");
    expect(phoneOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("ios");
    expect(phoneOf("Mozilla/5.0 (Windows NT 10.0)")).toBe("other");
  });
});
