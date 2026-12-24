import { describe, expect, it } from "vitest";
import type { SectionInstance } from "@scheniders/shared";
import { getSection } from "@scheniders/sections";
import { dressForPicture, type SampleProduct } from "./section-picture-samples";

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
  ])("gives %s content its own schema accepts", (type) => {
    const def = getSection(type);
    const dressed = dressForPicture(section(type), products);
    expect(def?.schema.safeParse(dressed.base).success).toBe(true);
    expect(dressed.base).not.toEqual(section(type).base);
  });

  it("puts the shop's photos in empty photo spots and leaves the library's own section alone", () => {
    const trio = section("collection_trio");
    const before = JSON.stringify(trio);
    const dressed = JSON.stringify(dressForPicture(trio, products).base);
    expect(dressed).toContain("https://x.test/a.jpg");
    expect(dressed).not.toContain('"image_url":""');
    expect(JSON.stringify(trio)).toBe(before);
  });

  it("works for a shop with no photos", () => {
    expect(() => dressForPicture(section("collection_trio"), [])).not.toThrow();
    expect(() => dressForPicture(section("scroll_story"), [])).not.toThrow();
  });
});
