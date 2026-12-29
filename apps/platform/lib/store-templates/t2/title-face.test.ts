import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EMPTY_BRAND_KIT, buildBrandKitVars } from "@scheniders/shared";
import { STORE_TEMPLATES } from "../index";

const LOOKS = path.resolve(__dirname, "../../../../../packages/sections/src/looks/t2");

/** A look sets its titles smaller in a wider title face of the shop's choosing,
 *  and further apart in one with deeper letters. Both are told from the width of
 *  the look's own face, which its CSS says itself: with the wrong number there, a
 *  shop that changed nothing would have its titles set for another face. */
describe("a t2 look's own title face", () => {
    const looks = STORE_TEMPLATES.filter((tpl) => tpl.id.startsWith("t2_"));

    it("is one of five", () => {
        expect(looks).toHaveLength(5);
    });

    it.each(looks.map((tpl) => [tpl.id, tpl] as const))("%s: stands as wide as its CSS says", (id, tpl) => {
        const css = readFileSync(path.join(LOOKS, id.replace("t2_", ""), "css.ts"), "utf8");
        const own = /--t2-own:([\d.]+)/.exec(css)?.[1];
        const vars = buildBrandKitVars({ ...EMPTY_BRAND_KIT, ...tpl.brand_kit }, { locale: "ar" }) as Record<string, string>;
        expect(Number(own)).toBe(Number(vars["--bk-display-wide"]));
    });
});
