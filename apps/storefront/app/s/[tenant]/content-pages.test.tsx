// A store builder store's contact, FAQ and about pages are always its own.
// The pre-builder pages there told every shop's shoppers "We reply fast ⚡
// Avg response: 12 minutes" and "Same-day Baghdad. 48h provinces.", with a
// support email, hours and a city no merchant set, in English. With no
// sections, or no such page, the contact and FAQ pages show the store's
// own questions and WhatsApp instead, and an about page, which only the
// shop can write, is not there at all.

import { beforeAll, describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyStoreConfigV2, type StoreConfigV2 } from "@scheniders/shared";
import type { V2Page as V2PageComponent } from "@/components/v2-page";
import type { Tenant } from "@/lib/types";

let currentTenant: Tenant;

vi.mock("@/lib/tenant", () => ({
  getTenantBySlug: async () => currentTenant,
  getTenantByCustomDomain: async () => currentTenant,
}));

vi.mock("@/lib/queries", () => ({
  listProducts: async () => [],
  listCategories: async () => [],
}));

// The builder page names the sections it renders.
vi.mock("@/components/v2-page", () => ({
  V2Page: ({ page }: Parameters<typeof V2PageComponent>[0]) => (
    <main data-v2-page="">
      {page.sections.map((s) => (
        <section key={s.id} data-section-type={s.type} />
      ))}
    </main>
  ),
}));

// The pre-builder pages: their promo line and a marker for their body.
vi.mock("@/components/schneiders/page-shell", () => ({
  SchneidersPageShell: ({ promo, children }: { promo?: React.ReactNode; children: React.ReactNode }) => (
    <div data-legacy-page="">
      {promo}
      {children}
    </div>
  ),
}));

function tenantWith(configure: (v2: StoreConfigV2) => void): Tenant {
  const v2 = emptyStoreConfigV2();
  configure(v2);
  return {
    id: "t1",
    business_name: "متجر العطور",
    slug: "shop",
    status: "active",
    branding: {},
    store_config_v2: v2,
  };
}

const params = Promise.resolve({ tenant: "shop" });

// The first load of a page compiles its whole import graph: every store
// section and look, most of vitest's 5 s per-test limit on a CI runner. Load
// the three once here, under the hook's own limit, so the first test does not
// carry that cost.
beforeAll(async () => {
  await Promise.all([import("./contact/page"), import("./faq/page"), import("./about/page")]);
}, 60_000);

async function markup(pageId: "contact" | "faq" | "about"): Promise<string> {
  if (pageId === "contact") {
    const { default: ContactPage } = await import("./contact/page");
    return renderToStaticMarkup(await ContactPage({ params }));
  }
  if (pageId === "faq") {
    const { default: FaqPage } = await import("./faq/page");
    return renderToStaticMarkup(await FaqPage({ params }));
  }
  const { default: AboutPage } = await import("./about/page");
  return renderToStaticMarkup(await AboutPage({ params }));
}

function sectionTypes(html: string): string[] {
  return Array.from(html.matchAll(/data-section-type="([^"]+)"/g), (m) => m[1] ?? "");
}

const NOT_FOUND = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };

describe("contact and FAQ pages of a store builder store", () => {
  const SHOWN = { contact: ["faq_contact_split"], faq: ["faq_accordion"] } as const;

  for (const pageId of ["contact", "faq"] as const) {
    it(`${pageId}: shows the store's own questions when the merchant left it empty`, async () => {
      currentTenant = tenantWith((v2) => {
        const page = v2.pages.find((p) => p.page_id === pageId);
        if (!page) throw new Error(`no ${pageId} page in the empty config`);
        page.sections = [];
      });
      const html = await markup(pageId);
      expect(sectionTypes(html)).toEqual(SHOWN[pageId]);
      expect(html).not.toContain("data-legacy-page");
      expect(html).not.toMatch(/minute|15 min/i);
    });

    it(`${pageId}: shows them too when the config has no such page`, async () => {
      currentTenant = tenantWith((v2) => {
        v2.pages = v2.pages.filter((p) => p.page_id !== pageId);
      });
      const html = await markup(pageId);
      expect(sectionTypes(html)).toEqual(SHOWN[pageId]);
      expect(html).not.toContain("data-legacy-page");
    });
  }

  it("faq: describes to search engines exactly the questions the page answers", async () => {
    currentTenant = tenantWith((v2) => {
      v2.pages = v2.pages.filter((p) => p.page_id !== "faq");
    });
    const html = await markup("faq");
    const ld = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1] ?? "";
    expect(ld).toContain("أكدر أدفع عند الاستلام؟");
    // No delivery time is set, so the delivery question is not on the page.
    expect(ld).not.toContain("شكد يطول التوصيل؟");
    // The returns question is answered from the shop's settings: with no
    // return window set, and no number or email to message, what the
    // shopper can still do (changeAtConfirmLine); no ask to message.
    expect(ld).toContain("شنو سياسة الإرجاع؟");
    expect(ld).toContain("تكدر تغيّر طلبك أو تلغيه لما نتواصل وياك حتى نأكد الطلب");
    expect(ld).not.toContain("راسلنا");
  });

  it("faq: answers the returns question with the return window the shop set", async () => {
    currentTenant = tenantWith((v2) => {
      v2.pages = v2.pages.filter((p) => p.page_id !== "faq");
      v2.commerce = { ...v2.commerce, returns_policy: { window_days: 7 } };
    });
    const ld = (await markup("faq")).match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1] ?? "";
    expect(ld).toContain("تكدر ترجّع طلبك خلال 7 أيام من يوم ما يوصلك.");
  });

  it("keeps the pre-builder contact page for a store without a builder config", async () => {
    currentTenant = { ...tenantWith(() => undefined), store_config_v2: null };
    expect(await markup("contact")).toContain("data-legacy-page");
  });
});

describe("about page of a store builder store", () => {
  it("is not there when the merchant left it empty, or the config has no such page", async () => {
    for (const configure of [
      (v2: StoreConfigV2) => {
        const page = v2.pages.find((p) => p.page_id === "about");
        if (!page) throw new Error("no about page in the empty config");
        page.sections = [];
      },
      (v2: StoreConfigV2) => {
        v2.pages = v2.pages.filter((p) => p.page_id !== "about");
      },
    ]) {
      currentTenant = tenantWith(configure);
      await expect(markup("about")).rejects.toMatchObject(NOT_FOUND);
    }
  });

  it("shows the merchant's own about sections", async () => {
    currentTenant = tenantWith((v2) => {
      const page = v2.pages.find((p) => p.page_id === "about");
      if (!page) throw new Error("no about page in the empty config");
      page.sections = [{ id: "a1", type: "brand_story", enabled: true, base: {} }];
    });
    expect(sectionTypes(await markup("about"))).toEqual(["brand_story"]);
  });
});
