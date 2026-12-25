import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  EARLY_COMPLETE_ATTR,
  EARLY_FLOATED_ATTR,
  EARLY_OPEN_ATTR,
  EARLY_TOGGLE_ATTR,
} from "@scheniders/sections/helpers/early-steps";
import { CAPTION_SCALE, LIFT_PX } from "@scheniders/sections/helpers/floating-field";

// Before the page's scripts run, sections helpers/early-steps.ts marks what is
// open and globals.css draws it. A mark or a measure changed on one side only
// would make the order form jump when it comes alive.
const css = readFileSync(join(__dirname, "..", "app", "globals.css"), "utf8");
const rule = (selector: string) => css.slice(css.indexOf(`\n${selector} {`)).split("}")[0];

describe("the order form's early steps in globals.css", () => {
  it("draws every mark the script sets", () => {
    for (const mark of [EARLY_OPEN_ATTR, EARLY_FLOATED_ATTR, EARLY_COMPLETE_ATTR, EARLY_TOGGLE_ATTR]) {
      expect(css).toContain(`[${mark}]`);
    }
  });

  it("raises a label exactly as far as the live field does", () => {
    expect(rule(`[${EARLY_FLOATED_ATTR}] label`)).toContain(`transform: scale(${CAPTION_SCALE});`);
    expect(rule(`[${EARLY_FLOATED_ATTR}] label > span > span > span`)).toContain(`transform: translateY(-${LIFT_PX}px);`);
  });
});
