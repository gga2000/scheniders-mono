/// <reference types="vitest/globals" />

// Our own words carry a mark, so a change of look knows them from the
// merchant's. After changing a look's, a trade's or a section's starting
// words: pnpm exec vitest run apps/platform/lib/look-switch -u
// The list only grows: an old shop still holds the words of its first day.

import { expect, it } from "vitest";
import { SECTIONS_MANIFEST } from "@/lib/sections-manifest";
import { buildStarterStoreConfigV2 } from "@/lib/starter-store";
import { STORE_TEMPLATES } from "@/lib/store-templates";
import { CONTENT_PACKS } from "@/lib/store-templates/content-packs";
import { atomsOf } from "./fields";
import { isPlatformPhoto, isPlatformWord, wordMark } from "./platform-words";
import marks from "./platform-words.json";

/** The marks of everything a shop can open with today: every look with every
 *  trade's words, and what a part says when it is added by hand. */
function currentMarks(): Set<string> {
    const now = new Set<string>();
    const add = (value: unknown) => {
        for (const atom of atomsOf(value)) if (atom.kind !== "photo") now.add(wordMark(atom.value));
    };
    for (const look of STORE_TEMPLATES) {
        for (const pack of CONTENT_PACKS) {
            const cfg = buildStarterStoreConfigV2({ templateId: look.id, packId: pack.id, businessName: "" });
            for (const page of cfg.pages) for (const section of page.sections) add(section.base);
            for (const section of Object.values(cfg.globals)) if (section) add(section.base);
        }
    }
    for (const entry of SECTIONS_MANIFEST) add(entry.defaultProps);
    return now;
}

it("knows every word a shop can open with today", async () => {
    const all = [...new Set([...marks, ...currentMarks()])].sort();
    await expect(`${JSON.stringify(all, null, 0).replaceAll(",", ",\n")}\n`).toMatchFileSnapshot("platform-words.json");
});

it("tells our words from the merchant's, whatever the spaces around them", () => {
    expect(isPlatformWord("يا هلا بيك!")).toBe(true);
    expect(isPlatformWord("  يا  هلا بيك! ")).toBe(true);
    expect(isPlatformWord("مكابات، كل شي لطفلك")).toBe(false);
});

it("tells our starting photos from the merchant's", () => {
    const uploads = "https://x.supabase.co/storage/v1/object/public/tenant-assets";
    expect(isPlatformPhoto(`${uploads}/store-templates/original/hero.webp`)).toBe(true);
    expect(isPlatformPhoto("/example-products/looks/t4_dar/room-living.webp")).toBe(true);
    expect(isPlatformPhoto(`${uploads}/6b1f/hero.webp`)).toBe(false);
});
