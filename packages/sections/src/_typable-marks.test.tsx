// @vitest-environment jsdom
// =====================================================================
// Words a merchant can click and type on the page itself
// =====================================================================
// In the store editor `data-i18n-field="title_i18n"` says which field a line's
// words are kept in, and what is typed on that line is written there. A mark
// that names the wrong field writes one line's words over another's, and one
// that names no field drops them. So every section is drawn with each field
// holding its own name as its words, and each mark must sit on the words it
// names. A bare `data-i18n-field` only keeps mixed Arabic and English in
// order (globals.css): the editor passes over it.
// =====================================================================

import { describe, expect, it } from "vitest";
import { cleanup } from "@testing-library/react";
import { parseFieldPath } from "@scheniders/shared";
import { BUILTIN_SECTIONS } from "./index";
import { drawInTestBrowser, examplesOf, show } from "./_every-section";
import { childOf, isLocalizedText, type SchemaNode } from "./_filled-props";
import type { AnySectionDefinition } from "./_types";

/** The same props, each localized text now holding the name of its own field.
 *  `gap`: the first entry of every list has no words yet, so a section that
 *  leaves it out must still name the others by their place in the list. */
function named(node: SchemaNode | undefined, value: unknown, gap: boolean, path = "", empty = false): unknown {
  if (value === undefined || value === null) return value;
  if (isLocalizedText(node)) return { ar: empty ? "" : `§${path}§` };
  if (Array.isArray(value)) {
    return value.map((item, i) => named(childOf(node, i), item, gap, `${path}[${i}]`, empty || (gap && i === 0)));
  }
  if (typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, named(childOf(node, key), item, gap, path ? `${path}.${key}` : key, empty)]),
  );
}

const CONTROLS = "a, button, input, select, summary, textarea";

/** What is wrong with the marks on the page. `own`: every field has its words. */
function wrongMarks(schema: SchemaNode, own: boolean): string[] {
  return [...document.body.querySelectorAll("[data-i18n-field]")].flatMap((line) => {
    const field = line.getAttribute("data-i18n-field") ?? "";
    const words = ((line as HTMLInputElement).placeholder ?? line.textContent ?? "").trim();
    const shown = [...words.matchAll(/§([^§]+)§/g)].map((m) => m[1]);
    if (field === "" || field === "true") {
      return shown.length === 1 && words === `§${shown[0]}§` ? [`${shown[0]}: its line has no name`] : [];
    }
    if (!isLocalizedText(parseFieldPath(field).reduce<SchemaNode | undefined>(childOf, schema))) {
      return [`${field}: not a text of this section`];
    }
    const problems: string[] = [];
    // Words of the section's own stand in for a field left empty.
    if (own ? !shown.includes(field) : shown.some((name) => name !== field)) {
      problems.push(`${field}: its line shows ${JSON.stringify(words.slice(0, 60))}`);
    }
    if (line.querySelector(CONTROLS)) problems.push(`${field}: its line holds a control`);
    return problems;
  });
}

drawInTestBrowser();

describe("the marks on a section's words", () => {
  it.each(BUILTIN_SECTIONS.map((s) => [s.type, s as AnySectionDefinition] as const))("%s", async (_type, section) => {
    const schema = section.schema as unknown as SchemaNode;
    const found = new Set<string>();
    for (const { props } of examplesOf(section)) {
      for (const gap of [false, true]) {
        await show(section, named(schema, props, gap));
        for (const problem of wrongMarks(schema, !gap)) found.add(problem);
        cleanup();
      }
    }
    // As a new shop gets it: its lists still empty, the section's own words shown.
    await show(section, section.defaultProps);
    for (const problem of wrongMarks(schema, false)) found.add(problem);
    expect([...found]).toEqual([]);
  }, 30_000);
});
