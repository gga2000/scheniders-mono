import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnySectionDefinition } from "../../_types";
import { getSection } from "../../index";
import type { LookHeaderProps } from "../types";
import { DugmaHeader } from "./dugma/chrome.client";
import { FuseHeader } from "./fuse/chrome.client";
import { Name, NAME_CSS } from "./name";
import { SammiaHeader } from "./sammia/chrome.client";
import { ShashaHeader } from "./shasha/chrome.client";
import { TakkaHeader } from "./takka/chrome.client";

const HEADERS: [string, ComponentType<LookHeaderProps>][] = [
  ["takka", TakkaHeader],
  ["shasha", ShashaHeader],
  ["sammia", SammiaHeader],
  ["fuse", FuseHeader],
  ["dugma", DugmaHeader],
];

describe("a name where there is little room", () => {
  it("reads in its own direction, and stands on the page's side", () => {
    const drawn = (locale: "ar" | "en") => renderToStaticMarkup(<Name locale={locale}>JBL Flip 6 سبيكر</Name>);
    expect(drawn("ar")).toMatch(/<span dir="auto" class="t8-name text-right">/);
    expect(drawn("en")).toMatch(/<span dir="auto" class="t8-name text-left">/);
  });

  // The bar brings the rule itself: a cart has no other name to bring it.
  it.each(HEADERS)("%s: the shop's name in the bar ends the same way", (_look, Header) => {
    const header = getSection("site_header") as AnySectionDefinition;
    const ctx = { tenant: { id: "t", slug: "s", business_name: "عالم الموبايل Mobile World" }, runtime: { locale: "ar", page_id: "cart" } } as unknown as LookHeaderProps["ctx"];
    const html = renderToStaticMarkup(<Header props={header.schema.parse(header.defaultProps)} ctx={ctx} categories={[]} />);
    expect(html).toMatch(/<span translate="no" dir="auto" class="t8-name text-center">عالم الموبايل Mobile World/);
    expect(html).toContain(NAME_CSS.trim());
  });
});
