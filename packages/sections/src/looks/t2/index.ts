// The looks of thread 2: phones, gaming, appliances, car accessories, tools.

import type { LookPack } from "../types";
import { EnamelFooter, EnamelHeader } from "./enamel/chrome.lazy";
import { enamelGrid } from "./enamel/grid";
import { LiveryFooter, LiveryHeader } from "./livery/chrome.lazy";
import { liveryGrid } from "./livery/grid";
import { WorkshopFooter, WorkshopHeader } from "./workshop/chrome.lazy";
import { workshopGrid } from "./workshop/grid";
import { ENAMEL_ID, LIVERY_ID, NIGHTDESK_ID, VOLT_ID, WORKSHOP_ID } from "./ids";
import { NightFooter, NightHeader } from "./nightdesk/chrome.lazy";
import { nightGrid } from "./nightdesk/grid";
import { VoltFooter, VoltHeader } from "./volt/chrome.lazy";
import { voltGrid } from "./volt/grid";

export const t2Looks: LookPack = {
  grids: { [VOLT_ID]: voltGrid, [NIGHTDESK_ID]: nightGrid, [ENAMEL_ID]: enamelGrid, [LIVERY_ID]: liveryGrid, [WORKSHOP_ID]: workshopGrid },
  headers: { [VOLT_ID]: VoltHeader, [NIGHTDESK_ID]: NightHeader, [ENAMEL_ID]: EnamelHeader, [LIVERY_ID]: LiveryHeader, [WORKSHOP_ID]: WorkshopHeader },
  menuCategories: { [VOLT_ID]: 8, [NIGHTDESK_ID]: 8, [ENAMEL_ID]: 8, [LIVERY_ID]: 8, [WORKSHOP_ID]: 8 },
  headerOverHero: { [NIGHTDESK_ID]: "scene_hero", [LIVERY_ID]: "car_picker" },
  footers: { [VOLT_ID]: VoltFooter, [NIGHTDESK_ID]: NightFooter, [ENAMEL_ID]: EnamelFooter, [LIVERY_ID]: LiveryFooter, [WORKSHOP_ID]: WorkshopFooter },
};
