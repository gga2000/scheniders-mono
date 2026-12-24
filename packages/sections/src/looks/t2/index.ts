// The looks of thread 2: phones, gaming, appliances, car accessories, tools.

import { lookSections, type LookPack } from "../types";
import counterShelf from "./enamel/counter_shelf";
import enamelHero from "./enamel/enamel_hero";
import fitFinder from "./enamel/fit_finder";
import productSize from "./enamel/product_size";
import { EnamelFooter, EnamelHeader } from "./enamel/chrome.lazy";
import { enamelGrid } from "./enamel/grid";
import carCheck from "./livery/car_check";
import carPicker from "./livery/car_picker";
import routeList from "./livery/route_list";
import { LiveryFooter, LiveryHeader } from "./livery/chrome.lazy";
import { liveryGrid } from "./livery/grid";
import jobPicker from "./workshop/job_picker";
import pegboardHero from "./workshop/pegboard_hero";
import { WorkshopFooter, WorkshopHeader } from "./workshop/chrome.lazy";
import { workshopGrid } from "./workshop/grid";
import { ENAMEL_ID, LIVERY_ID, NIGHTDESK_ID, VOLT_ID, WORKSHOP_ID } from "./ids";
import productFacts from "./product_facts";
import { NightFooter, NightHeader } from "./nightdesk/chrome.lazy";
import { nightGrid } from "./nightdesk/grid";
import sceneHero from "./nightdesk/scene_hero";
import setupBuilder from "./nightdesk/setup_builder";
import { VoltFooter, VoltHeader } from "./volt/chrome.lazy";
import { voltGrid } from "./volt/grid";
import bentoLinks from "./volt/bento_links";
import deviceStage from "./volt/device_stage";
import shopPromises from "./shop_promises";
import specCompare from "./volt/spec_compare";

export const t2Looks: LookPack = {
  sections: lookSections(productFacts, shopPromises, deviceStage, bentoLinks, specCompare, sceneHero, setupBuilder, enamelHero, counterShelf, fitFinder, productSize, carPicker, carCheck, routeList, pegboardHero, jobPicker),
  grids: { [VOLT_ID]: voltGrid, [NIGHTDESK_ID]: nightGrid, [ENAMEL_ID]: enamelGrid, [LIVERY_ID]: liveryGrid, [WORKSHOP_ID]: workshopGrid },
  headers: { [VOLT_ID]: VoltHeader, [NIGHTDESK_ID]: NightHeader, [ENAMEL_ID]: EnamelHeader, [LIVERY_ID]: LiveryHeader, [WORKSHOP_ID]: WorkshopHeader },
  footers: { [VOLT_ID]: VoltFooter, [NIGHTDESK_ID]: NightFooter, [ENAMEL_ID]: EnamelFooter, [LIVERY_ID]: LiveryFooter, [WORKSHOP_ID]: WorkshopFooter },
};
