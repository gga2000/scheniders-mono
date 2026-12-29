// @vitest-environment jsdom
// =====================================================================
// Every line of the tech looks can be written on the page itself
// =====================================================================
// In the store editor a merchant taps a line in the preview and types there.
// That works for a line whose element names its field (_typable-marks.test.tsx
// checks that the name is right). Here: no line of these looks is left out,
// the names in a section's lists (folders, jobs, road signs) among them.
// =====================================================================

import { describe, expect, it } from "vitest";
import { cleanup } from "@testing-library/react";
import { drawInTestBrowser, examplesOf, show } from "../../_every-section";
import { named, type SchemaNode } from "../../_filled-props";
import { t2Sections } from "./sections";

drawInTestBrowser();

describe("the lines of a tech section", () => {
  it.each(t2Sections.map((section) => [section.type, section] as const))("%s", async (_type, section) => {
    const left = new Set<string>();
    for (const { props } of examplesOf(section)) {
      // Each line holds the name of its own field.
      const page = await show(section, named(section.schema as unknown as SchemaNode, props));
      for (const [, field] of page.textContent?.matchAll(/§([^§]+)§/g) ?? []) {
        if (!page.querySelector(`[data-i18n-field="${field}"]`)) left.add(field);
      }
      cleanup();
    }
    expect([...left]).toEqual([]);
  });

  it.each([
    ["shop_promises", "promises[1].label_i18n"],
    ["bento_links", "items[1].label_i18n"],
    ["setup_builder", "items[1].label_i18n"],
    ["enamel_hero", "items[1].label_i18n"],
    ["route_list", "items[1].label_i18n"],
    ["job_picker", "items[1].label_i18n"],
  ])("the names in %s are drawn and can be typed on", async (type, field) => {
    const section = t2Sections.find((s) => s.type === type)!;
    const pages = [];
    for (const { props } of examplesOf(section)) {
      pages.push([...(await show(section, props)).querySelectorAll(`[data-i18n-field="${field}"]`)].length);
      cleanup();
    }
    expect(Math.min(...pages)).toBeGreaterThan(0);
  });
});
