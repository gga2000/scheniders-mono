// Labels the looks' own sections add to the editor form. A key the shared
// lists already name keeps its shared label (see section-field-labels).

import { T1_LABELS } from "./t1";
import { T2_LABELS } from "./t2";
import { T3_LABELS } from "./t3";
import { T4_LABELS } from "./t4";
import { T5_LABELS } from "./t5";
import { T6_LABELS } from "./t6";
import { T7_LABELS } from "./t7";
import { T9_LABELS } from "./t9";
import { T10_LABELS } from "./t10";
import type { LookLabels } from "./types";

const PACKS: LookLabels[] = [T1_LABELS, T2_LABELS, T3_LABELS, T4_LABELS, T5_LABELS, T6_LABELS, T7_LABELS, T9_LABELS, T10_LABELS];

export const LOOK_FIELD_LABELS: LookLabels["fields"] = Object.assign({}, ...PACKS.map((p) => p.fields));
export const LOOK_SECTION_FIELDS: NonNullable<LookLabels["sections"]> = Object.assign({}, ...PACKS.map((p) => p.sections));
export const LOOK_ENUM_LABELS: LookLabels["options"] = Object.assign({}, ...PACKS.map((p) => p.options));
