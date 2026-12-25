import { describe, expect, it } from "vitest";
import type { SectionInstance } from "@scheniders/shared";
import { getSection } from "@scheniders/sections";
import { dressForPicture, sampleProducts, type SampleProduct } from "./section-picture-samples";

const products: SampleProduct[] = [
  { id: "a", photo: "https://x.test/a.jpg" },
  { id: "b", photo: "https://x.test/b.jpg" },
];
const section = (type: string): SectionInstance => ({
  id: "s",
  type,
  enabled: true,
  base: (getSection(type)?.defaultProps ?? {}) as Record<string, unknown>,
});

describe("dressForPicture", () => {
  it.each([
    "instagram_grid",
    "logo_strip",
    "founder_note",
    "press_quotes",
    "testimonials_carousel",
    "numbers_stat_strip",
    "countdown_card",
    "scroll_story",
    "shop_the_look",
    "hero_stories",
    "html_embed",
  ])("gives %s content its own schema accepts", (type) => {
    const def = getSection(type);
    const dressed = dressForPicture(section(type), products, "ar");
    expect(def?.schema.safeParse(dressed.base).success).toBe(true);
    expect(dressed.base).not.toEqual(section(type).base);
  });

  it("puts the shop's photos in empty photo spots and leaves the library's own section alone", () => {
    const trio = section("collection_trio");
    const before = JSON.stringify(trio);
    const dressed = JSON.stringify(dressForPicture(trio, products, "ar").base);
    expect(dressed).toContain("https://x.test/a.jpg");
    expect(dressed).not.toContain('"image_url":""');
    expect(JSON.stringify(trio)).toBe(before);
  });

  it("works for a shop with no photos", () => {
    expect(() => dressForPicture(section("collection_trio"), [], "ar")).not.toThrow();
    expect(() => dressForPicture(section("scroll_story"), [], "ar")).not.toThrow();
  });

  it("speaks the preview's language", () => {
    expect(JSON.stringify(dressForPicture(section("press_quotes"), products, "ar").base)).toContain("اسم المجلة");
    expect(JSON.stringify(dressForPicture(section("press_quotes"), products, "en").base)).toContain("Magazine name");
  });
});

describe("sampleProducts", () => {
  const examples = [
    { id: "example-1", image_url: "/example-products/beauty-1-main.webp" },
    { id: "example-2", image_url: "/example-products/beauty-2-main.webp" },
  ];

  it("takes the shop's own photos, and only borrows while it has none", () => {
    expect(sampleProducts([{ id: "a", image_url: null }, { id: "b", images: ["/b.jpg"] }], examples)).toEqual([
      { id: "b", photo: "/b.jpg" },
    ]);
    expect(sampleProducts([{ id: "a", image_url: null }], examples)).toEqual([
      { id: "a", photo: "/example-products/beauty-1-main.webp" },
      { id: "a", photo: "/example-products/beauty-2-main.webp" },
    ]);
    expect(sampleProducts([], examples)[1]).toEqual({ id: "example-2", photo: "/example-products/beauty-2-main.webp" });
  });
});
