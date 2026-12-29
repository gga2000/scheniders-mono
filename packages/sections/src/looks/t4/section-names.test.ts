// These looks dress other parts by their name and move the first one of a page
// out from under the header. A part that is renamed or taken away would lose
// its dress without a sound, so every name in the styles must be a real part.

import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import "../../index";
import { getSection } from "../../_registry";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const files = readdirSync(HERE, { recursive: true, encoding: "utf8" }).filter((file) => /(?:^|[./\\])styles\.ts$/.test(file));

const namedIn = (css: string) => [...new Set([...css.matchAll(/data-section-type=([a-z_]+)/g)].map(([, type]) => type ?? ""))];

describe("parts these looks dress by name", () => {
  it("finds names in the styles", async () => {
    const { SINIYA_SKIN_CSS } = await import("./siniya/skin.styles");
    expect(namedIn(SINIYA_SKIN_CSS).length).toBeGreaterThan(15);
  });

  it.each(files)("%s names real parts only", async (file) => {
    const css = Object.values(await import(path.join(HERE, file))).filter((value) => typeof value === "string").join("\n");
    expect(namedIn(css).filter((type) => !getSection(type))).toEqual([]);
  });
});
