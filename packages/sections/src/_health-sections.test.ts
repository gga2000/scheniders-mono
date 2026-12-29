// The store check tells a merchant when the home page has no opening
// (home_has_hero). It knows the openings by a list, because packages/shared
// can't read this registry: this holds the list to the section library.

import { describe, expect, it } from "vitest";
import { isCoverSection } from "@scheniders/shared/health-rules";

import "./index";
import { listSections } from "./_registry";

/** Openings filed elsewhere in the library: a market's search bar, and the
 *  room photo, which opens a page in one of its layouts. */
const OTHER_OPENINGS = ["search_bar_live", "shop_the_look"];

describe("the store check knows every section that opens a page", () => {
  const sections = listSections();
  const base = (def: (typeof sections)[number]) => def.defaultProps as Record<string, unknown>;

  it.each(sections.filter((def) => def.category === "hero").map((def) => [def.type, def] as const))("%s", (_type, def) => {
    expect(isCoverSection({ type: def.type, base: base(def) })).toBe(true);
  });

  it("and takes nothing else for one", () => {
    const extra = sections.filter((def) => def.category !== "hero" && isCoverSection({ type: def.type, base: base(def) }));
    expect(extra.map((def) => def.type).filter((type) => !OTHER_OPENINGS.includes(type))).toEqual([]);
  });
});
