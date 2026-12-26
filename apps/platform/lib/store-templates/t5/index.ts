import type { StoreTemplate } from "../types";
import { foamTemplate } from "./foam";
import { ironTemplate } from "./iron";
import { lensTemplate } from "./lens";
import { pawTemplate } from "./paw";

export const T5_TEMPLATES: StoreTemplate[] = [lensTemplate, pawTemplate, ironTemplate, foamTemplate];
