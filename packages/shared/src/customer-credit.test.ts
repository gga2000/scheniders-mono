import { describe, expect, it } from "vitest";
import { creditCodeFromCookie, creditCookieValue, creditLinkPath, isCreditCode } from "./customer-credit";

const SHOP = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const OTHER = "0e0e0e0e-b5a6-4789-8f12-cd34ef567890";
const CODE = "0123456789abcdef0123";

describe("credit link", () => {
  it("keeps the code for the shop that sent it only", () => {
    const value = creditCookieValue(SHOP, CODE);
    expect(creditCodeFromCookie(SHOP, value)).toBe(CODE);
    expect(creditCodeFromCookie(OTHER, value)).toBeNull();
  });

  it("reads nothing from a missing or changed cookie", () => {
    expect(creditCodeFromCookie(SHOP, undefined)).toBeNull();
    expect(creditCodeFromCookie(SHOP, "")).toBeNull();
    expect(creditCodeFromCookie(SHOP, `${SHOP}.' or 1=1`)).toBeNull();
  });

  it("takes only codes the database makes", () => {
    expect(isCreditCode(CODE)).toBe(true);
    expect(isCreditCode(CODE.slice(1))).toBe(false);
    expect(isCreditCode("../../orders")).toBe(false);
    expect(creditLinkPath(CODE)).toBe(`/c/${CODE}`);
  });
});
