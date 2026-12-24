import { describe, expect, it } from "vitest";
import { findStarterPhotos, isStarterPhoto } from "@scheniders/shared";
import { buildStarterStoreConfigV2 } from "@/lib/starter-store";
import { ORIGINAL_ID } from "./scheniders-original";
import { SIGNATURE_STARTER_PHOTOS } from "./scheniders-signature";
import { PACK_ABOUT_PAGE_PHOTOS, PACK_STARTER_PHOTOS, applyPackStarterPhotos, packStarterPhotos } from "./pack-starter-photos";

const perfumeSpots = [SIGNATURE_STARTER_PHOTOS.hero, SIGNATURE_STARTER_PHOTOS.about, ...SIGNATURE_STARTER_PHOTOS.spotlights];

function homePhotos(packId: string): string[] {
  const cfg = buildStarterStoreConfigV2({ templateId: ORIGINAL_ID, packId, businessName: "متجر" });
  return findStarterPhotos(cfg).filter((s) => s.page_id === "home").map((s) => s.url);
}

describe("starter photos per kind of shop", () => {
  it("gives every kind of shop but perfume four photos of its own, each one a starter photo", () => {
    expect(Object.keys(PACK_STARTER_PHOTOS).sort()).toEqual(
      ["beauty", "booking", "coffee", "electronics", "fashion", "food", "furniture", "general", "gifts", "kids", "services"],
    );
    for (const p of Object.values(PACK_STARTER_PHOTOS)) {
      const all = [p.hero, p.about, ...p.spotlights];
      expect(new Set(all).size).toBe(4);
      for (const url of all) expect(isStarterPhoto(url)).toBe(true);
    }
  });

  it("opens a toy shop on its own photos, with no perfume photo left", () => {
    const urls = homePhotos("kids");
    const kids = PACK_STARTER_PHOTOS.kids;
    expect(urls).toEqual(expect.arrayContaining([kids.hero, kids.spotlights[0], kids.about]));
    for (const u of perfumeSpots) expect(urls).not.toContain(u);
  });

  it("keeps the original store's photos for a perfume shop", () => {
    const urls = homePhotos("perfume");
    expect(urls).toEqual(expect.arrayContaining([SIGNATURE_STARTER_PHOTOS.hero, SIGNATURE_STARTER_PHOTOS.about]));
  });

  it("reads the beauty showcase as beauty and knows no unknown pack", () => {
    expect(packStarterPhotos("beauty-showcase")).toBe(PACK_STARTER_PHOTOS.beauty);
    expect(packStarterPhotos("nope")).toBeUndefined();
    expect(packStarterPhotos(undefined)).toBeUndefined();
  });

  it("leaves a merchant's own photo where it is", () => {
    const cfg = buildStarterStoreConfigV2({ templateId: ORIGINAL_ID, packId: "perfume", businessName: "متجر" });
    const hero = cfg.pages.flatMap((p) => p.sections).find((s) => s.type === "hero_card_float");
    if (!hero) throw new Error("the original look has a hero");
    hero.base = { ...hero.base, bg_image_url: "https://example.com/mine.webp" };
    applyPackStarterPhotos(cfg, "kids");
    expect(hero.base.bg_image_url).toBe("https://example.com/mine.webp");
    expect(findStarterPhotos(cfg).map((s) => s.url)).toContain(PACK_STARTER_PHOTOS.kids.about);
  });

  it("fills the about page's top card for every kind of shop, perfume included", () => {
    expect(Object.keys(PACK_ABOUT_PAGE_PHOTOS).sort()).toEqual([...Object.keys(PACK_STARTER_PHOTOS), "perfume"].sort());
    for (const [packId, url] of Object.entries(PACK_ABOUT_PAGE_PHOTOS)) {
      expect(isStarterPhoto(url)).toBe(true);
      const cfg = buildStarterStoreConfigV2({ templateId: ORIGINAL_ID, packId, businessName: "متجر" });
      expect(findStarterPhotos(cfg).filter((s) => s.page_id === "about").map((s) => s.url)).toContain(url);
    }
  });

  it("adds no photo to a look that ships without photos", () => {
    const cfg = buildStarterStoreConfigV2({ templateId: "soft_light", packId: "kids", businessName: "متجر" });
    expect(findStarterPhotos(cfg)).toEqual([]);
  });
});
