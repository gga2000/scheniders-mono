// @vitest-environment jsdom
// =====================================================================
// Every line of the tech looks can be written on the page itself
// =====================================================================
// In the store editor a merchant taps a line in the preview and types there.
// That works for a line whose element names its field (_typable-marks.test.tsx
// checks that the name is right). Here: no line of these looks is left out.
// =====================================================================

import { describe, expect, it } from "vitest";
import { cleanup } from "@testing-library/react";
import { drawInTestBrowser, examplesOf, show } from "../../_every-section";
import { childOf, isLocalizedText, type SchemaNode } from "../../_filled-props";
import { t2Sections } from "./sections";

drawInTestBrowser();

describe("the lines of a tech section", () => {
  it.each(t2Sections.map((section) => [section.type, section] as const))("%s", async (_type, section) => {
    const schema = section.schema as unknown as SchemaNode;
    const lines = Object.keys(schema.def.shape ?? {}).filter((key) => isLocalizedText(childOf(schema, key)));
    const left = new Set<string>();
    for (const { props } of examplesOf(section)) {
      // Each line holds the name of its own field.
      const page = await show(section, { ...props, ...Object.fromEntries(lines.map((key) => [key, { ar: `§${key}§` }])) });
      for (const key of lines) {
        if (page.textContent?.includes(`§${key}§`) && !page.querySelector(`[data-i18n-field="${key}"]`)) left.add(key);
      }
      cleanup();
    }
    expect([...left]).toEqual([]);
  });
});
