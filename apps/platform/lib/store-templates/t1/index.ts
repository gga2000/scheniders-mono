import type { StoreTemplate } from "../types";
import { outfitTemplates } from "./outfit";
import { boxesTemplates } from "./boxes";
import { lapisTemplates } from "./lapis";
import { railTemplates } from "./rail";
import { trackTemplates } from "./track";

export const T1_TEMPLATES: StoreTemplate[] = [...outfitTemplates, ...boxesTemplates, ...lapisTemplates, ...railTemplates, ...trackTemplates];
