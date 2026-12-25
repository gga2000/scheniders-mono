import type { StoreTemplate } from "../types";
import { dialTemplate } from "./dial";
import { foamTemplate } from "./foam";
import { ironTemplate } from "./iron";
import { lensTemplate } from "./lens";
import { pawTemplate } from "./paw";

export const T5_TEMPLATES: StoreTemplate[] = [dialTemplate, lensTemplate, pawTemplate, ironTemplate, foamTemplate];
