// =====================================================================
// Kurdish in the words a store opens with
// =====================================================================
// The five fashion looks (t1_) and the five tech looks (t2_) open with every
// word in Arabic, English and Kurdish; a store on another look, or in another
// trade, still opens with Arabic and English, and its Kurdish readers read
// the Arabic. So:
//   - each of the ten, in the trade it was made for, says nothing without
//     its Kurdish, down to its categories and its product details;
//   - in every direction × pack, a promise the store shows by the shop's
//     settings is known by its Kurdish words too. One that is not would
//     stand in a Kurdish store while the shop has it switched off.
// =====================================================================

import { describe, expect, it } from "vitest";
import type { I18nString } from "@scheniders/shared";
import { isDeliveryTimeLabel, isDoorCheckText, promiseTopic } from "@scheniders/shared/service-promises";
import { LOOK_PLANS } from "@/lib/look-shops/plans";
import { buildStarterStoreConfigV2, starterTaxonomy } from "@/lib/starter-store";
import { CONTENT_PACKS } from "./content-packs";
import { STORE_TEMPLATES } from "./index";

/** Every text in a value, by where it stands. */
function textsIn(value: unknown, path = ""): { path: string; text: I18nString }[] {
    if (Array.isArray(value)) return value.flatMap((v, i) => textsIn(v, `${path}[${i}]`));
    if (typeof value !== "object" || value === null) return [];
    if ("ar" in value && typeof value.ar === "string") return [{ path, text: value as I18nString }];
    return Object.entries(value).flatMap(([key, v]) => textsIn(v, path ? `${path}.${key}` : key));
}

const opened = (templateId: string, packId: string) => buildStarterStoreConfigV2({ templateId, packId, businessName: "متجر" });
const KURDISH_LOOKS = STORE_TEMPLATES.map((t) => t.id).filter((id) => /^t[12]_/.test(id));

describe("the fashion and tech looks in Kurdish", () => {
    it.each(KURDISH_LOOKS)("%s opens with nothing left in Arabic", (look) => {
        const { pack } = LOOK_PLANS[look];
        const { categories, attribute_defs } = starterTaxonomy(pack, look);
        const texts = [...textsIn(opened(look, pack)), ...textsIn(categories, "categories"), ...textsIn(attribute_defs, "details")];
        expect(texts.length).toBeGreaterThan(100);
        // A name written the same in both (a brand, "Wi-Fi") needs no third.
        const missing = texts.filter(({ text }) => text.ar?.trim() && text.ar !== text.en && !text.ku?.trim());
        expect(missing.map(({ path, text }) => `${path}: ${text.ar}`)).toEqual([]);
    });
});

describe("a promise in Kurdish", () => {
    it("is known as the promise its Arabic is, in every look and trade", () => {
        const seen = { door: 0, time: 0, topic: 0 };
        for (const template of STORE_TEMPLATES) {
            for (const pack of CONTENT_PACKS) {
                for (const { path, text } of textsIn(opened(template.id, pack.id))) {
                    if (!text.ku) continue;
                    const where = `${template.id} × ${pack.id} ${path}: ${text.ku}`;
                    expect(isDoorCheckText(text.ku), `door check, ${where}`).toBe(isDoorCheckText(text.ar));
                    expect(isDeliveryTimeLabel(text.ku), `delivery time, ${where}`).toBe(isDeliveryTimeLabel(text.ar));
                    expect(promiseTopic(text.ku), `question or policy title, ${where}`).toBe(promiseTopic(text.ar));
                    if (isDoorCheckText(text.ar)) seen.door++;
                    if (isDeliveryTimeLabel(text.ar)) seen.time++;
                    if (promiseTopic(text.ar)) seen.topic++;
                }
            }
        }
        expect(Math.min(seen.door, seen.time, seen.topic)).toBeGreaterThan(0);
    });
});
