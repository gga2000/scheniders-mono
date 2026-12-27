import type { StoreTemplate } from "../types";
import { deechTemplate } from "./deech";
import { foamTemplate } from "./foam";
import { ghatsaTemplate } from "./ghatsa";
import { ironTemplate } from "./iron";
import { lensTemplate } from "./lens";
import { misamTemplate } from "./misam";
import { pawTemplate } from "./paw";

export const T5_TEMPLATES: StoreTemplate[] = [lensTemplate, pawTemplate, ironTemplate, foamTemplate, deechTemplate, ghatsaTemplate, misamTemplate];
