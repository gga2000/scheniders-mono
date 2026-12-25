import { describe, expect, it, vi } from "vitest";

const tenant = {
  business_name: "متجر الواحة",
  store_config: {},
  store_config_v2: { brand_kit: { identity: { name: "Oasis" } }, default_locale: "ar" },
};

vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/route-guards", () => ({ resolveStoreTenant: vi.fn(async () => tenant), requireStoreTenant: vi.fn() }));
vi.mock("@/lib/seo", () => ({
  getRequestOrigin: async () => null,
  htmlLangFor: () => "ar",
  ogLocaleFor: () => "ar_IQ",
  getStorefrontBase: async () => ({ storeBase: "/s/oasis" }),
  storeDisplayName: () => "Oasis",
  storeOgImage: () => null,
}));
vi.mock("@/lib/made-share-picture", () => ({ storeCardPicture: async () => undefined }));
vi.mock("@/lib/storefront-runtime", () => ({ pageSeo: () => ({}) }));
vi.mock("@/components/cart-hydrator", () => ({ CartHydrator: () => null }));
vi.mock("@/components/html-lang", () => ({ HtmlLang: () => null }));
vi.mock("@/components/schneiders/analytics-pixels", () => ({ SchneidersAnalyticsPixels: () => null }));
vi.mock("@/lib/capi-context", () => ({ visitorExternalIdHash: async () => null }));
vi.mock("@/components/schneiders/newsletter-popup", () => ({ SchneidersNewsletterPopup: () => null }));
vi.mock("@/lib/draft-view", () => ({ isQuietViewRequest: () => false }));

import { generateMetadata } from "./layout";

describe("store layout metadata", () => {
  it("names the tab, the share card and the home-screen label after the shop alone", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ tenant: "oasis" }) });
    if (!("openGraph" in meta)) throw new Error("the store was not found");
    expect(meta.title).toBe("Oasis");
    expect(meta.openGraph?.title).toBe("Oasis");
    expect(meta.twitter?.title).toBe("Oasis");
    expect(meta.appleWebApp?.title).toBe("Oasis");
  });
});
