// The looks' own sections, joined in registration order. Kept apart from the
// drawings in ./index: the store editor needs every section's settings, and
// none of the headers, footers and cards.

import type { AnySectionDefinition } from "../_types";
import { t1Sections } from "./t1/sections";
import { t2Sections } from "./t2/sections";
import { t3Sections } from "./t3/sections";
import { t4Sections } from "./t4/sections";
import { t5Sections } from "./t5/sections";
import { t6Sections } from "./t6/sections";
import { t7Sections } from "./t7/sections";
import { t9Sections } from "./t9/sections";
import { t10Sections } from "./t10/sections";

export const LOOK_SECTIONS: AnySectionDefinition[] = [
  ...t1Sections,
  ...t2Sections,
  ...t3Sections,
  ...t4Sections,
  ...t5Sections,
  ...t6Sections,
  ...t7Sections,
  ...t9Sections,
  ...t10Sections,
];
