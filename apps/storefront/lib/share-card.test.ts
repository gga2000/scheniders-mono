import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Tenant } from "./types";

const HOST = "oasis.example.com";
let request: Record<string, string> = {};
vi.mock("next/headers", () => ({ headers: async () => new Headers(request) }));

import { builtInPageMetadata, storeDescription, storePageMetadata, storeTitle } from "./share-card";
import { sharePictureVersion } from "./share-picture";

const PICTURE = "https://project.supabase.co/storage/v1/object/public/brand/share.png";
const tenant = {
  id: "t1",
  business_name: "Oasis LLC",
  store_config: {},
  store_config_v2: {
    default_locale: "ar",
    brand_kit: { identity: { name: "الواحة", og_image_url: PICTURE } },
    pages: [
      { page_id: "home", sections: [], meta: { description: { ar: "عطور أصلية" } } },
      { page_id: "faq", sections: [], meta: { title: { ar: "أسئلة" }, noindex: true } },
    ],
  },
} as unknown as Tenant;

beforeEach(() => {
  request = { host: HOST, "x-forwarded-proto": "https", "x-store-base": "" };
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
});

describe("share cards", () => {
  it("falls back to the brand name and the home page's description", () => {
    expect(storeTitle(tenant)).toBe("الواحة");
    expect(storeDescription(tenant)).toBe("عطور أصلية");
  });

  it("gives a page its own title, address and the store's picture, on both cards", async () => {
    const meta = await storePageMetadata({ tenant, tenantParam: "oasis", path: "/categories/men", title: "رجالي — الواحة" });
    const picture = `https://${HOST}/share-picture/${sharePictureVersion(PICTURE)}`;
    expect(meta.alternates?.canonical).toBe(`https://${HOST}/categories/men`);
    // The page's own description stays absent: the layout's is inherited.
    expect(meta.description).toBeUndefined();
    expect(meta.openGraph).toEqual({
      type: "website",
      locale: "ar_IQ",
      siteName: "الواحة",
      title: "رجالي — الواحة",
      description: "عطور أصلية",
      url: `https://${HOST}/categories/men`,
      images: [{ url: picture, type: "image/jpeg", alt: "رجالي — الواحة" }],
    });
    expect(meta.twitter).toMatchObject({
      card: "summary_large_image",
      title: "رجالي — الواحة",
      images: [{ url: picture }],
    });
  });

  it("keeps the store's path where stores share one address, and claims none without a host", async () => {
    const page = { tenant, tenantParam: "oasis", path: "/about", title: "منو احنا" };
    request = { host: "localhost:3001" };
    expect((await storePageMetadata(page)).alternates?.canonical).toBe("http://localhost:3001/s/oasis/about");
    request = {};
    expect((await storePageMetadata(page)).alternates).toBeUndefined();
  });

  it("lets the merchant's own page words win, and keeps their noindex", async () => {
    const meta = await builtInPageMetadata({ tenant, tenantParam: "oasis", pageId: "faq", path: "/faq", title: "الأسئلة — الواحة" });
    expect(meta.title).toBe("أسئلة");
    expect(meta.openGraph?.title).toBe("أسئلة");
    expect(meta.robots).toEqual({ index: false, follow: false });
  });

  it("titles the page alone when there is no store", async () => {
    expect(
      await builtInPageMetadata({ tenant: null, tenantParam: "x", pageId: "faq", path: "/faq", title: "الأسئلة" }),
    ).toEqual({ title: "الأسئلة" });
  });
});
