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

describe("stylesheets", () => {
    // Such a rule makes every added or removed element re-style the whole page (lib/screen-mark.ts).
    it("never ask :has() of <html> or <body>", () => {
        const app = join(__dirname, "../app");
        const sheets = readdirSync(app, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".css"));
        expect(sheets.length).toBeGreaterThan(1);
        const found = sheets.flatMap((file) =>
            (readFileSync(join(app, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").match(/(?:^|[\s,>}(])(?:html|body|:root)[^\s,>{]*:has\([^)]*\)/g) ?? [])
                .map((rule) => `${file}: ${rule.trim()}`));
        expect(found).toEqual([]);
    });
});
