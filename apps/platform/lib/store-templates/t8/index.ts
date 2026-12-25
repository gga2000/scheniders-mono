import type { StoreTemplate } from "../types";
import { fuseTemplate } from "./fuse";
import { sammiaTemplate } from "./sammia";
import { shashaTemplate } from "./shasha";
import { takkaTemplate } from "./takka";

export const T8_TEMPLATES: StoreTemplate[] = [takkaTemplate, shashaTemplate, sammiaTemplate, fuseTemplate];
