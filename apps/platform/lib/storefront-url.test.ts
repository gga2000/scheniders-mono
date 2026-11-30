import { describe, expect, it } from "vitest";
import {
  buildStorefrontUrl,
  DEFAULT_DEV_STOREFRONT_PORT,
  pickPrimaryDomain,
  storefrontAssetUrl,
} from "./storefront-url";

describe("buildStorefrontUrl", () => {
  it("uses the configured local origin when the platform runs on localhost", () => {
    // The bug this replaces hardcoded :3001, so a storefront started on any
    // other port was invisible — the editor preview silently showed whatever
    // was listening on 3001 instead.
    expect(
      buildStorefrontUrl({
        slug: "scheniders-iraq",
        rootDomain: "localhost:3012",
        hostname: "localhost",
      }),
    ).toBe("http://localhost:3012/s/scheniders-iraq");
  });

  it("falls back to the conventional dev port when nothing local is configured", () => {
    // NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN defaults to the production domain,
    // which is unreachable from localhost.
    expect(
      buildStorefrontUrl({
        slug: "s",
        rootDomain: "scheniders.com",
        hostname: "localhost",
      }),
    ).toBe(`http://localhost:${DEFAULT_DEV_STOREFRONT_PORT}/s/s`);
  });

  it("prefers a verified custom domain in production", () => {
    expect(
      buildStorefrontUrl({
        slug: "s",
        customDomain: "shop.example.com",
        rootDomain: "scheniders.com",
        hostname: "app.scheniders.com",
      }),
    ).toBe("https://shop.example.com");
  });

  it("builds a subdomain from the root domain when there is no custom domain", () => {
    expect(
      buildStorefrontUrl({
        slug: "s",
        rootDomain: "scheniders.com",
        hostname: "app.scheniders.com",
      }),
    ).toBe("https://s.scheniders.com");
  });

  it("never sends a localhost preview to https", () => {
    // http, always: a local dev server has no certificate, and https here
    // fails the iframe with no visible error.
    const url = buildStorefrontUrl({
      slug: "s",
      customDomain: "shop.example.com",
      rootDomain: "localhost:3012",
      hostname: "localhost",
    });
    expect(url.startsWith("http://")).toBe(true);
  });
});

describe("pickPrimaryDomain", () => {
  it("prefers the real www domain over the bare one and the vercel.app host", () => {
    expect(
      pickPrimaryDomain([
        { domain: "scheniders-storefront.vercel.app", created_at: "2026-08-17" },
        { domain: "scheniders.com", created_at: "2026-09-05" },
        { domain: "www.scheniders.com", created_at: "2026-09-05" },
      ]),
    ).toBe("www.scheniders.com");
  });

  it("never picks a vercel.app host, so the store falls back to its subdomain", () => {
    expect(
      pickPrimaryDomain([{ domain: "scheniders-storefront.vercel.app", created_at: "2026-08-17" }]),
    ).toBeNull();
    expect(
      buildStorefrontUrl({
        slug: "scheniders",
        customDomain: pickPrimaryDomain([{ domain: "scheniders-storefront.vercel.app", created_at: null }]),
        rootDomain: "usefermi.com",
        hostname: "app.usefermi.com",
      }),
    ).toBe("https://scheniders.usefermi.com");
  });

  it("returns null with no verified domain", () => {
    expect(pickPrimaryDomain([])).toBeNull();
  });

  it("is stable: the oldest wins a tie", () => {
    expect(
      pickPrimaryDomain([
        { domain: "b.example.com", created_at: "2026-02-01" },
        { domain: "a.example.com", created_at: "2026-01-01" },
      ]),
    ).toBe("a.example.com");
  });
});

describe("storefrontAssetUrl", () => {
  it("reads a storefront public file from the storefront root domain", () => {
    expect(storefrontAssetUrl("/scent-notes/mint.webp", "usefermi.com")).toBe(
      "https://usefermi.com/scent-notes/mint.webp",
    );
  });

  it("uses http for a local storefront", () => {
    expect(storefrontAssetUrl("/scent-notes/mint.webp", "localhost:3001")).toBe(
      "http://localhost:3001/scent-notes/mint.webp",
    );
  });

  it("leaves uploaded images and protocol-relative URLs alone", () => {
    const uploaded =
      "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/product-images/a.webp";
    expect(storefrontAssetUrl(uploaded, "usefermi.com")).toBe(uploaded);
    expect(storefrontAssetUrl("//cdn.example.com/a.webp", "usefermi.com")).toBe(
      "//cdn.example.com/a.webp",
    );
  });
});
