import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SIGNUP_WHATSAPP_OFF } from "@scheniders/shared/signup-whatsapp";

/*
 * usefermi.com and /features are plain files with their claims typed by hand.
 * This holds the counts to the list they count, the plan marks to their tools,
 * and keeps out what a new shop cannot do.
 */

const read = (path: string) => readFileSync(join(__dirname, "../public", path), "utf8");
const landing = read("landing/index.html");
const features = read("features/index.html");

const json = (id: string): unknown => {
    const found = new RegExp(`<script type="application/json" id="${id}">([\\s\\S]*?)</script>`).exec(features)?.[1];
    if (found === undefined) throw new Error(`not in the features page: ${id}`);
    return JSON.parse(found);
};
const screens = json("fdata") as [string, [string, [string, string][]][]][];
const marks = json("ftier") as string[];
const tools = screens.flatMap(([, groups]) => groups.flatMap(([, items]) => items));

describe("the features page's list", () => {
    it("has one plan mark per tool", () => {
        expect(marks).toHaveLength(tools.length);
    });

    it("says how many tools and screens it lists", () => {
        expect(features).toContain(`<b><span class="n">${tools.length}</span> ميزة</b>`);
        expect(features).toContain(`<b class="n">${screens.length}</b> شاشة`);
        expect(features).toContain(`موزعة على <span class="n">${screens.length}</span> شاشة`);
    });
});

describe("what a new shop cannot do is not promised", () => {
    it.each([
        ["the home page", landing],
        ["the features page", features],
    ])("%s: no order import from Excel, no Al-Waseet link", (_page, html) => {
        expect(html).not.toMatch(/استيراد من (Excel|إكسل)/);
        expect(html).not.toMatch(/ربط (Prime و)?الوسيط/);
    });

    it("the sign-up sheet promises no WhatsApp code while the code is off by default", () => {
        expect(SIGNUP_WHATSAPP_OFF.phone_code).toBe(false);
        expect(landing).not.toContain("رمز تأكيد بالواتساب");
    });
});

describe("the home page's film", () => {
    it("loads only a few clips ahead of the scene on screen", () => {
        expect(landing).toContain("c<=curClip+AHEAD&&c<CLIPS");
    });
});
