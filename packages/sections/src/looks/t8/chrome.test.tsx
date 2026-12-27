// The bar of these looks lies on the home page's opening. The store has to
// know that (a card for a returning customer goes under the opening, not
// under the bar), and a shop may hide its opening.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnySectionDefinition, ClientSectionContext, SectionRenderContext } from "../../_types";
import { getSection } from "../../index";
import { headerOverHero } from "../index";
import { DugmaHeader } from "./dugma/chrome.client";
import { FuseHeader } from "./fuse/chrome.client";
import { t8Looks } from "./index";
import { SammiaHeader } from "./sammia/chrome.client";
import { t8Sections } from "./sections";
import { ShashaHeader } from "./shasha/chrome.client";
import { TakkaHeader } from "./takka/chrome.client";

const HEADERS = { t8_takka: TakkaHeader, t8_shasha: ShashaHeader, t8_sammia: SammiaHeader, t8_fuse: FuseHeader, t8_dugma: DugmaHeader };
const LOOKS = Object.entries(HEADERS);

const header = getSection("site_header") as AnySectionDefinition;
const draw = (Header: (typeof HEADERS)["t8_takka"], page: string) =>
  renderToStaticMarkup(
    <Header
      props={header.schema.parse(header.defaultProps)}
      ctx={{ tenant: { id: "t", slug: "s", business_name: "متجر" }, runtime: { locale: "ar", page_id: page } } as unknown as SectionRenderContext as ClientSectionContext}
      categories={[]}
    />,
  );
const bar = (html: string) => /<header[^>]*class="([^"]*)"/.exec(html)?.[1] ?? "";

describe("the bar of the tech looks", () => {
  it("covers every look of the family", () => {
    expect(Object.keys(HEADERS).sort()).toEqual(Object.keys(t8Looks.headers ?? {}).sort());
  });

  it.each(LOOKS)("%s: lies on the opening of the home page, and the store knows it", (id, Header) => {
    expect(bar(draw(Header, "home")).split(" ")).toContain("absolute");
    expect(bar(draw(Header, "cart")).split(" ")).not.toContain("absolute");
    expect(headerOverHero({ look_id: id })).toBe(true);
  });

  it.each(LOOKS)("%s: takes a line of its own where another part stands first", (_id, Header) => {
    const opening = /:not\(\[data-section-type=(\w+)\]\)\) \[data-look-header\]\{position:relative/.exec(draw(Header, "home").replaceAll("&gt;", ">"))?.[1];
    expect(t8Sections.map((s) => s.type)).toContain(opening);
  });
});
