import { lookSections } from "../types";
import counterShelf from "./enamel/counter_shelf";
import enamelHero from "./enamel/enamel_hero";
import fitFinder from "./enamel/fit_finder";
import productSize from "./enamel/product_size";
import carCheck from "./livery/car_check";
import carPicker from "./livery/car_picker";
import routeList from "./livery/route_list";
import deskRow from "./nightdesk/desk_row";
import sceneHero from "./nightdesk/scene_hero";
import setupBuilder from "./nightdesk/setup_builder";
import productFacts from "./product_facts";
import shopPromises from "./shop_promises";
import bentoLinks from "./volt/bento_links";
import deviceStage from "./volt/device_stage";
import specBar from "./volt/spec_bar";
import specCompare from "./volt/spec_compare";
import jobPicker from "./workshop/job_picker";
import pegboardHero from "./workshop/pegboard_hero";
import worksOn from "./workshop/works_on";

export const t2Sections = lookSections(
  productFacts,
  shopPromises,
  deviceStage,
  bentoLinks,
  specBar,
  specCompare,
  sceneHero,
  setupBuilder,
  deskRow,
  enamelHero,
  counterShelf,
  fitFinder,
  productSize,
  carPicker,
  carCheck,
  routeList,
  pegboardHero,
  jobPicker,
  worksOn,
);
