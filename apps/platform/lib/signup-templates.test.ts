import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BUSINESS_TYPE_IDS } from "@/lib/business-types";
import { WALL_LOOKS, wallLook } from "@/lib/look-shops/wall-looks";
import { signupShopFilm } from "@/lib/merchant-guide/intro-films";
import { signupTemplates } from "./signup-templates";

const { byTrade, wall, count } = signupTemplates();
const ids = (trade: (typeof BUSINESS_TYPE_IDS)[number]) => (byTrade[trade] ?? []).map((template) => template.id);

describe("the templates in the sign-up film", () => {
    it("fills the street for every kind of shop, each template once, its own first", () => {
        for (const trade of BUSINESS_TYPE_IDS) {
            expect(new Set(ids(trade)).size, trade).toBe(6);
            expect(wallLook(ids(trade)[0])?.suits, trade).toContain(trade);
        }
        expect(ids("toys").slice(0, 3)).toEqual(["t3_quilt", "t3_blocks", "kids"]);
    });

    it("never stands Fermi's first shop beside its twin", () => {
        expect(ids("perfume")).toContain("scheniders_signature");
        expect(ids("perfume")).not.toContain("scheniders_original");
    });

    it("shows sixteen on the wall, from all over it, and counts them all", () => {
        expect(wall).toHaveLength(16);
        expect(new Set(wall.map((look) => wallLook(look.id)?.group)).size).toBeGreaterThanOrEqual(8);
        expect(count).toBe(WALL_LOOKS.length);
    });

    it("has a film for every kind of shop", () => {
        for (const film of [...BUSINESS_TYPE_IDS.map(signupShopFilm), "day-done", "day-order"]) {
            for (const file of [`${film}.mp4`, `${film}.jpg`, `${film}-end.jpg`]) {
                expect(existsSync(resolve(__dirname, "../public/onboarding", file)), file).toBe(true);
            }
        }
    });
});
