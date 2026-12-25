import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "zod";
import { StoreBaseProvider } from "./helpers/store-context";
import { parseSectionProps } from "./_parse-props";
import { RenderSection } from "./RenderSection";
import trust_badge_row from "./trust_badge_row";
import type { SectionInstance, SectionRenderContext } from "./_types";

const schema = z.object({
  title: z.string(),
  groups: z.array(z.object({ items: z.array(z.string()).max(2) })).max(2),
});

describe("parseSectionProps", () => {
  it("reads the first items a list takes, in every list that is too long", () => {
    const props = { title: "a", groups: [{ items: ["1", "2", "3"] }, { items: ["4"] }, { items: ["5", "6", "7"] }] };
    expect(parseSectionProps(schema, props)).toEqual({
      success: true,
      data: { title: "a", groups: [{ items: ["1", "2"] }, { items: ["4"] }] },
    });
    expect(props.groups).toHaveLength(3);
  });

  it("still refuses props with anything else wrong", () => {
    expect(parseSectionProps(schema, { title: 5, groups: [{ items: ["1", "2", "3"] }] }).success).toBe(false);
    expect(parseSectionProps(schema, { groups: [] }).success).toBe(false);
  });
});

const runtime = {
  page_id: "home" as const,
  breakpoint: "mobile" as const,
  locale: "en" as const,
  audience_segments: [],
  ab_test_arms: {},
  now: new Date("2026-12-25T00:00:00Z"),
};
const renderCtx = { tenant: { id: "t", business_name: "Shop" } as never, runtime, products: [], categories: [] } as unknown as SectionRenderContext;

function drawn(base: unknown): string {
  const instance = { id: "s", type: "trust_badge_row", enabled: true, base } as SectionInstance;
  return renderToStaticMarkup(
    React.createElement(StoreBaseProvider, { base: "", children: null }, React.createElement(RenderSection, { instance, runtime, renderCtx })),
  );
}

describe("RenderSection with one item too many", () => {
  it("shows the section with the items it takes, not nothing", () => {
    const items = Array.from({ length: 7 }, (_, i) => ({ icon_url: "", label_i18n: { en: `Badge number ${i + 1}` } }));
    const html = drawn({ ...trust_badge_row.defaultProps, items });
    expect(html).toContain("Badge number 6");
    expect(html).not.toContain("Badge number 7");
  });
});
