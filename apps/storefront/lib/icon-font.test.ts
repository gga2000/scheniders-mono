import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ICON_NAMES } from "@scheniders/sections/helpers/icon-names";
import iconFontFile from "./icon-font-file.json";
import { ICON_FONT_CSS, ICON_FONT_PATH } from "./icon-font";

const APP = join(__dirname, "..");

describe("self-hosted icon font", () => {
  it("was built from the current ICON_NAMES (else run scripts/update-icon-font.mjs)", () => {
    expect(iconFontFile.names).toEqual([...ICON_NAMES]);
  });

  it("ships the file its name promises", () => {
    const font = readFileSync(join(APP, "public", ICON_FONT_PATH));
    expect(font.subarray(0, 4).toString("latin1")).toBe("wOF2");
    expect(ICON_FONT_PATH).toContain(createHash("sha256").update(font).digest("hex").slice(0, 12));
    expect(ICON_FONT_CSS).toContain(ICON_FONT_PATH);
  });

  it("keeps the first paint free of other servers", () => {
    const layout = readFileSync(join(APP, "app/layout.tsx"), "utf8");
    expect(layout).not.toMatch(/rel="stylesheet"|googleapis|gstatic/);
  });
});
