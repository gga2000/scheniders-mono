import type { StoreTemplate } from "../types";
import { enamelTemplate } from "./enamel";
import { liveryTemplate } from "./livery";
import { nightdeskTemplate } from "./nightdesk";
import { workshopTemplate } from "./workshop";
import { voltTemplate } from "./volt";

export const T2_TEMPLATES: StoreTemplate[] = [voltTemplate, nightdeskTemplate, enamelTemplate, liveryTemplate, workshopTemplate];
