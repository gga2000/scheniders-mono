import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PoweredByFermi } from "./powered-by-fermi";

const html = (locale: "ar" | "en" | "ku", slug?: string) => renderToStaticMarkup(<PoweredByFermi locale={locale} storeSlug={slug} />);

describe("PoweredByFermi", () => {
  it("says who we are, in the shopper's language", () => {
    expect(html("en")).toContain("Powered by Fermi");
    expect(html("en")).toContain("order system for online stores in Iraq");
    expect(html("ar")).toContain("يشتغل بنظام فيرمي");
    expect(html("ar")).toContain("ما ينسى طلب، ما يغلط، ما يكرر");
    expect(html("ku")).toContain("بە سیستەمی فێرمی کار دەکات");
  });

  it("links to WhatsApp and the site, with the shop as the campaign content", () => {
    const out = html("ar", "oasis");
    expect(out).toContain('href="https://wa.me/9647746128551?text=');
    expect(out).toContain("0774 612 8551");
    expect(out).toContain('href="https://usefermi.com/?utm_source=store&amp;utm_medium=powered-by&amp;utm_content=oasis"');
    expect(out).toContain('rel="noopener"');
  });

  it("works without a store slug", () => {
    expect(html("en")).toContain('href="https://usefermi.com/?utm_source=store&amp;utm_medium=powered-by"');
  });

  it("reads right to left only for Arabic and Kurdish, and keeps the page's own direction attribute off", () => {
    expect(html("ar")).toContain("[direction:rtl]");
    expect(html("ku")).toContain("[direction:rtl]");
    expect(html("en")).not.toContain("[direction:rtl]");
    expect(html("ar")).not.toMatch(/<aside[^>]* dir=/);
  });

  it("names no courier and promises nothing it cannot back", () => {
    for (const l of ["ar", "en"] as const) expect(html(l)).not.toMatch(/prime|برايم|guarantee|مضمون|free|مجان/i);
  });
});
