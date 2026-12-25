// @vitest-environment jsdom
// Which sections the library adds empty: drawn as it adds them, on every page
// they can go on, and again filled in.

import { expect, it } from "vitest";
import { BUILTIN_SECTIONS } from "./index";
import { drawInTestBrowser, examplesOf, PAGES, show } from "./_every-section";
import { productRuntime } from "./_pdp-fixtures";
import { NEEDS_FILLING } from "./needs-filling";
import type { AnySectionDefinition, SectionRenderContext } from "./_types";

drawInTestBrowser();

/** The section draws something on this page, with any of these fields. */
async function draws(section: AnySectionDefinition, filled: unknown[], page: SectionRenderContext["runtime"]["page_id"]): Promise<boolean> {
  for (const props of filled) {
    const drawn = await show(section, props, {
      ...PAGES[section.type],
      runtime: { ...productRuntime, page_id: page },
      ...(page === "product" ? {} : { product: undefined }),
    });
    if (drawn.childElementCount > 0) return true;
  }
  return false;
}

it("lists the sections that are empty as added, and show once filled", async () => {
  const found: string[] = [];
  for (const section of BUILTIN_SECTIONS as readonly AnySectionDefinition[]) {
    const asAdded = [section.schema.parse(section.defaultProps)];
    const examples = examplesOf(section).map(({ props }) => props);
    for (const page of section.valid_on) {
      if ((await draws(section, asAdded, page)) || !(await draws(section, examples, page))) continue;
      found.push(section.type);
      break;
    }
  }
  expect(found.sort()).toEqual([...NEEDS_FILLING]);
}, 60_000);
