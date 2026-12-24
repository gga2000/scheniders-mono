import { describe, expect, it } from "vitest";
import { toSectionTenant } from "./section-tenant";
import { liveOffersOf } from "./offer-basket";
import type { OfferRule, PageConfig } from "@scheniders/shared";
import type { SectionTenant } from "../types";

// The signup row: `business_name` is whatever the merchant typed at signup
// (often a placeholder), and there is no logo on `branding` yet.
const signupTenant: SectionTenant = {
  id: "t1",
  business_name: "lm",
  slug: "lmi",
  status: "trial",
  branding: {},
};

describe("toSectionTenant brand identity", () => {
  it("shows the brand kit name and logo the merchant set, not the signup values", () => {
    const out = toSectionTenant(signupTenant, {
      name: "بيت الحقائب",
      logo_url: "https://cdn.example.com/logo.png",
    });
    expect(out.business_name).toBe("بيت الحقائب");
    expect(out.branding.logo_url).toBe("https://cdn.example.com/logo.png");
  });

  it("falls back to the signup name and logo when the identity is empty or missing", () => {
    const withLogo: SectionTenant = { ...signupTenant, branding: { logo_url: "https://cdn.example.com/old.png" } };
    expect(toSectionTenant(withLogo, { name: "   ", logo_url: "" })).toMatchObject({
      business_name: "lm",
      branding: { logo_url: "https://cdn.example.com/old.png" },
    });
    expect(toSectionTenant(withLogo)).toMatchObject({
      business_name: "lm",
      branding: { logo_url: "https://cdn.example.com/old.png" },
    });
    expect(toSectionTenant(signupTenant, null).branding.logo_url).toBeNull();
  });

  it("trims the identity name", () => {
    expect(toSectionTenant(signupTenant, { name: "  بيت الحقائب " }).business_name).toBe("بيت الحقائب");
  });
});

describe("toSectionTenant config", () => {
  const contactPage: PageConfig = {
    page_id: "contact",
    sections: [{ id: "c1", type: "faq_contact_split", enabled: true, base: {} }],
  };
  const withPages = (pages: PageConfig[]) => ({
    ...signupTenant,
    store_config_v2: { commerce: {}, enabled_locales: ["ar" as const], pages },
  });

  it("does not pass the pages on to sections", () => {
    expect(toSectionTenant(withPages([contactPage])).store_config_v2).toEqual({ commerce: {}, enabled_locales: ["ar"] });
  });
});

describe("toSectionTenant offers", () => {
  it("passes the shop's live offers on, so the store shows what the checkout charges", () => {
    const rule: OfferRule = {
      id: "o1",
      scope: { kind: "store" },
      condition: { minSubtotalIqd: 50000, minPieces: null, governorates: null },
      reward: { kind: "free_delivery" },
      isActive: true,
      combines: true,
      startsAt: null,
      endsAt: null,
    };
    const live_offers = { rules: [rule], groups: [] };
    expect(liveOffersOf(toSectionTenant({ ...signupTenant, live_offers }))).toEqual(live_offers);
    expect(toSectionTenant(signupTenant).live_offers).toBeNull();
  });
});
