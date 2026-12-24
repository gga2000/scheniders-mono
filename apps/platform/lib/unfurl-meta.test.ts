import { describe, expect, it } from "vitest";
import { extractMeta } from "./unfurl-meta";

const PAGE = new URL("https://shop.example/a/b");

describe("extractMeta", () => {
    it("reads the preview in either attribute order", () => {
        const html = `<head><TITLE lang="ar">عطر &amp; هدية</TITLE>
            <meta content="Envoy" property="og:title"><meta name="description" content="Fresh &quot;scent&quot;">
            <meta property='og:image' content='/p.jpg'></head>`;
        expect(extractMeta(html, PAGE)).toEqual({
            title: "Envoy",
            description: 'Fresh "scent"',
            image: "https://shop.example/p.jpg",
        });
    });

    it("falls back to the title tag, and to nothing", () => {
        expect(extractMeta("<title>Shop</title>", PAGE).title).toBe("Shop");
        expect(extractMeta("<title>never closed", PAGE)).toEqual({ title: null, description: null, image: null });
    });

    it("never takes an image that is not a web address", () => {
        expect(extractMeta('<meta property="og:image" content="javascript:alert(1)">', PAGE).image).toBeNull();
    });

    it("reads a page built to be slow in one pass", () => {
        const started = performance.now();
        for (const piece of ["<meta ", "<title", "<title>", '<meta name="', "<meta name=x content="]) {
            extractMeta(piece.repeat(200_000 / piece.length), PAGE);
        }
        expect(performance.now() - started).toBeLessThan(1_000);
    });
});
