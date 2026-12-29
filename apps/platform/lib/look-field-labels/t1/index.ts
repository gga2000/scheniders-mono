import type { LookLabels } from "../types";
import { OUTFIT_LABELS } from "./outfit";
import { BOXES_LABELS } from "./boxes";
import { LAPIS_LABELS } from "./lapis";
import { RAIL_LABELS } from "./rail";
import { TRACK_LABELS } from "./track";

const LOOKS: LookLabels[] = [OUTFIT_LABELS, BOXES_LABELS, LAPIS_LABELS, RAIL_LABELS, TRACK_LABELS];

export const T1_LABELS: LookLabels = {
    fields: Object.assign({}, ...LOOKS.map((l) => l.fields)),
    options: Object.assign({}, ...LOOKS.map((l) => l.options)),
    sections: Object.assign({}, ...LOOKS.map((l) => l.sections)),
};
