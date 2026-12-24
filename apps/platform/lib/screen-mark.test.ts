// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { markOrdersScreen, markTillScreen } from "@/lib/screen-mark";

const root = document.documentElement;

describe("screen marks", () => {
    it("names the screen on <html> while its element is there", () => {
        const leave = markOrdersScreen(document.createElement("div"));
        expect(root.dataset.screen).toBe("orders");
        leave?.();
        expect(root.dataset.screen).toBeUndefined();
    });

    it("keeps the next screen's name when the old one leaves after it", () => {
        const leaveOrders = markOrdersScreen(document.createElement("div"));
        const leaveTill = markTillScreen(document.createElement("div"));
        leaveOrders?.();
        expect(root.dataset.screen).toBe("till");
        leaveTill?.();
        expect(root.dataset.screen).toBeUndefined();
    });
});

const platform = join(__dirname, "..");

/** Every file under `dir` ending in `ending`, without its comments. */
function read(dir: string, ending: string): { file: string; text: string }[] {
    return readdirSync(join(platform, dir), { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(ending))
        .map((file) => ({ file, text: readFileSync(join(platform, dir, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "") }));
}

describe("stylesheets", () => {
    // Such a rule makes every added or removed element re-style the whole page (lib/screen-mark.ts).
    it("never ask :has() of <html> or <body>", () => {
        const sheets = read("app", ".css");
        expect(sheets.length).toBeGreaterThan(1);
        const found = sheets.flatMap(({ file, text }) =>
            (text.match(/(?:^|[\s,>}(])(?:html|body|:root)[^\s,>{]*:has\([^)]*\)/g) ?? []).map((rule) => `${file}: ${rule.trim()}`));
        expect(found).toEqual([]);
    });

    // «the first/last one's insides»: the browser then re-styles the whole
    // insides of a neighbour each time a list gains or loses an item, on every
    // page. Order cards were styled two or three times over while scrolling.
    // Name the element with a data attribute instead.
    it("never style the insides of a first, last or nth child", () => {
        const inside = /:(?:first|last|only|nth(?:-last)?)-(?:child|of-type)(?:\([^)]*\))?[^\s,>+~{]*(?:\s*[>+~]\s*|\s+)[^\s,{][^,{]*/g;
        const rules = read("app", ".css").flatMap(({ file, text }) =>
            (text.match(/[^{};]+(?=\{)/g) ?? []).flatMap((selector) => (selector.match(inside) ?? []).map((found) => `${file}: ${found.trim()}`)));
        const classes = ["app", "components"].flatMap((dir) => read(dir, ".tsx")).flatMap(({ file, text }) =>
            (text.match(/\b(?:group|in|\*\*)-(?:first|last|only|odd|even|nth)\b[^\s"'`]*/g) ?? []).map((found) => `${file}: ${found}`));
        expect([...rules, ...classes]).toEqual([]);
    });
});
