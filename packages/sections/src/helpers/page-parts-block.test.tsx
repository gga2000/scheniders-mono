import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { FilledPart } from "@scheniders/shared";
import { PagePartsBlock } from "./page-parts-block";

const SIZES: FilledPart = {
  id: "t1",
  kind: "table",
  name: "جدول المقاسات",
  rows: [
    ["المقاس", "الصدر"],
    ["M", "96"],
  ],
};

const cellsOf = (html: string, tag: "th" | "td") =>
  [...html.matchAll(new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`, "g"))].map((m) => m[1]);

describe("PagePartsBlock", () => {
  it("shows each part under the owner's name, in order", () => {
    const parts: FilledPart[] = [
      { id: "a", kind: "list", name: "شنو بالعلبة", items: ["شاحن", "كيبل"] },
      { id: "b", kind: "fixed", name: "الضمان", text: "سنة كاملة" },
    ];
    const html = renderToStaticMarkup(<PagePartsBlock parts={parts} locale="ar" look="express" />);
    expect(html.indexOf("شنو بالعلبة")).toBeLessThan(html.indexOf("الضمان"));
    expect(html.match(/<li /g)).toHaveLength(2);
    expect(html).toContain("سنة كاملة");
  });

  it("puts the first table column on the right in Arabic, on the left in English", () => {
    const ar = renderToStaticMarkup(<PagePartsBlock parts={[SIZES]} locale="ar" look="classic" />);
    expect(cellsOf(ar, "th")).toEqual(["الصدر", "المقاس"]);
    expect(cellsOf(ar, "td")).toEqual(["96", "M"]);

    const en = renderToStaticMarkup(<PagePartsBlock parts={[SIZES]} locale="en" look="classic" />);
    expect(cellsOf(en, "th")).toEqual(["المقاس", "الصدر"]);
  });

  it("fills a short row so every row has the same columns", () => {
    const ragged: FilledPart = { ...SIZES, rows: [["a", "b", "c"], ["1"]] };
    const html = renderToStaticMarkup(<PagePartsBlock parts={[ragged]} locale="en" look="express" />);
    expect(cellsOf(html, "td")).toEqual(["1", "", ""]);
  });
});
