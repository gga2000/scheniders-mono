import { lookSections } from "../types";
import stitchName from "./ghurza/stitch_name";
import yarnBands from "./ghurza/yarn_bands";
import holdRide from "./hawa/hold_ride";
import wheelSize from "./hawa/wheel_size";
import campHours from "./kashta/camp_hours";
import packList from "./kashta/pack_list";
import productScene from "./product_scene";
import lightSpots from "./sandana/light_spots";
import waterGrow from "./sandana/water_grow";
import cupCount from "./sangeen/cup_count";
import teaStrength from "./sangeen/tea_strength";

export const t6Sections = lookSections(productScene, teaStrength, cupCount, stitchName, yarnBands, waterGrow, lightSpots, holdRide, wheelSize, campHours, packList);
