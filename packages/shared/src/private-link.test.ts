import { describe, expect, it } from "vitest";
import { isPrivateLinkPath } from "./private-link";
import { scrubAnalyticsUrl } from "./analytics-url";

describe("a link only one customer was sent", () => {
  it("is known on the store's own host and in path mode, and nowhere else", () => {
    expect(["/address/tok", "/s/rose/address/tok", "/address/tok/", "/b/k7m2", "/s/rose/b/k7m2", "/g/k7m2", "/w/k7m2"].every(isPrivateLinkPath)).toBe(true);
    expect(["/address", "/products/address", "/p/address/x", "/s/rose/address", "/b", "/products/b", "/s/b/products"].some(isPrivateLinkPath)).toBe(false);
  });

  it("never reaches web analytics with its secret", () => {
    expect(scrubAnalyticsUrl("https://rose.usefermi.com/address/secret")).toBe("https://rose.usefermi.com/address");
    expect(scrubAnalyticsUrl("https://usefermi.com/s/rose/address/secret?x=1")).toBe("https://usefermi.com/s/rose/address?x=1");
    expect(scrubAnalyticsUrl("https://rose.usefermi.com/b/secret")).toBe("https://rose.usefermi.com/b");
    expect(scrubAnalyticsUrl("https://rose.usefermi.com/products/musk")).toBe("https://rose.usefermi.com/products/musk");
  });
});
