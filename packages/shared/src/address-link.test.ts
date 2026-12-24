import { describe, expect, it } from "vitest";
import { isAddressLinkPath } from "./address-link";
import { scrubAnalyticsUrl } from "./analytics-url";

describe("a customer's address link", () => {
  it("is known on the store's own host and in path mode, and nowhere else", () => {
    expect(["/address/tok", "/s/rose/address/tok", "/address/tok/"].every(isAddressLinkPath)).toBe(true);
    expect(["/address", "/products/address", "/p/address/x", "/s/rose/address"].some(isAddressLinkPath)).toBe(false);
  });

  it("never reaches web analytics with its token", () => {
    expect(scrubAnalyticsUrl("https://rose.usefermi.com/address/secret")).toBe("https://rose.usefermi.com/address");
    expect(scrubAnalyticsUrl("https://usefermi.com/s/rose/address/secret?x=1")).toBe("https://usefermi.com/s/rose/address?x=1");
    expect(scrubAnalyticsUrl("https://rose.usefermi.com/products/musk")).toBe("https://rose.usefermi.com/products/musk");
  });
});
