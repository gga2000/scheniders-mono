import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2 } from "./index";
import { findStarterPhotos, isStarterPhoto, starterPhotosToSwap } from "./starter-photos";

const T = "https://x.supabase.co/storage/v1/object/public/tenant-assets/store-templates/scheniders/";

describe("starter photos", () => {
    it("knows a template photo from an icon or the shop's own photo", () => {
        expect(isStarterPhoto(`${T}hero.webp`)).toBe(true);
        expect(isStarterPhoto(`${T}about.jpg`)).toBe(true);
        expect(isStarterPhoto(`${T}trust.svg`)).toBe(false);
        expect(isStarterPhoto("https://x.supabase.co/storage/v1/object/public/tenant-assets/abc/hero.webp")).toBe(false);
    });

    it("knows a look's campaign and about photo from its scene and its example goods", () => {
        expect(isStarterPhoto("/example-products/looks/t1_outfit/campaign.webp")).toBe(true);
        expect(isStarterPhoto("/example-products/looks/t1_track/about.webp")).toBe(true);
        expect(isStarterPhoto("/example-products/looks/t1_rail/walk.webp")).toBe(true);
        expect(isStarterPhoto("/example-products/looks/t1_track/keeper.webp")).toBe(false);
        expect(isStarterPhoto("/example-products/looks/t1_outfit/p1.webp")).toBe(false);
    });

    it("finds each shown field still holding one, nested lists included", () => {
        const cfg = emptyStoreConfigV2();
        const home = cfg.pages.find((p) => p.page_id === "home");
        if (!home) throw new Error("no home page");
        home.sections = [
            { id: "a", type: "hero_card_float", enabled: true, base: { bg_image_url: `${T}hero.webp` } },
            { id: "b", type: "category_spotlight_pair", enabled: true, base: { items: [{ image_url: `${T}1.webp` }, { image_url: "https://own/2.webp" }, { image_url: `${T}3.jpg` }] } },
            { id: "c", type: "about_spotlight", enabled: false, base: { bg_image_url: `${T}about.jpg` } },
        ];
        expect(findStarterPhotos(cfg)).toEqual([
            { page_id: "home", section_id: "a", section_type: "hero_card_float", field: "bg_image_url", count: 1, url: `${T}hero.webp` },
            { page_id: "home", section_id: "b", section_type: "category_spotlight_pair", field: "items", count: 2, url: `${T}1.webp` },
        ]);
        expect(starterPhotosToSwap(cfg)).toEqual([]);
        expect(starterPhotosToSwap({ ...cfg, template: { direction_id: "scheniders_original", version: 1, applied_at: "2026-12-16T00:00:00Z" } })).toHaveLength(2);
    });
});
