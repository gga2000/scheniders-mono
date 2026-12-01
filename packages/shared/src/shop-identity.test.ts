import { describe, expect, it } from "vitest";
import { resolveShopIdentity, SHOP_IDENTITY_COLUMNS, shopIdentityFromRow } from "./shop-identity";

describe("resolveShopIdentity", () => {
  it("shows the published identity over the sign-up name and the account logo", () => {
    // Shop #100167 on 29 Nov: signed up as «lm», named «بيت الحقائب» in the setup guide.
    expect(
      resolveShopIdentity({
        identityName: "بيت الحقائب",
        identityLogoUrl: "https://cdn.example/bags.png",
        businessName: "lm",
        brandingLogoUrl: "https://cdn.example/old.png",
      }),
    ).toEqual({ name: "بيت الحقائب", logoUrl: "https://cdn.example/bags.png" });
  });

  it("falls back to the tenant row when the identity has nothing", () => {
    expect(
      resolveShopIdentity({ identityName: "  ", identityLogoUrl: null, businessName: " Perfume House ", brandingLogoUrl: "https://cdn.example/p.png" }),
    ).toEqual({ name: "Perfume House", logoUrl: "https://cdn.example/p.png" });
  });

  it("has no logo and an empty name when neither source has one", () => {
    expect(resolveShopIdentity({})).toEqual({ name: "", logoUrl: null });
  });

  it("reads each field on its own: a logo from the account, the name from the identity", () => {
    expect(resolveShopIdentity({ identityName: "Bags", businessName: "lm", brandingLogoUrl: "https://cdn.example/a.png" })).toEqual({
      name: "Bags",
      logoUrl: "https://cdn.example/a.png",
    });
  });
});

describe("shopIdentityFromRow", () => {
  it("reads a row selected with SHOP_IDENTITY_COLUMNS", () => {
    for (const alias of ["business_name", "branding_logo_url", "identity_name", "identity_logo_url"]) {
      expect(SHOP_IDENTITY_COLUMNS).toContain(alias);
    }
    expect(
      shopIdentityFromRow({ business_name: "lm", branding_logo_url: null, identity_name: "Bags", identity_logo_url: "https://cdn.example/b.png" }),
    ).toEqual({ name: "Bags", logoUrl: "https://cdn.example/b.png" });
    expect(shopIdentityFromRow(null)).toEqual({ name: "", logoUrl: null });
  });
});
