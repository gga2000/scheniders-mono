import { lookSections } from "../types";
import dressSpin from "./nafnuf/dress_spin";
import hemLength from "./nafnuf/hem_length";
import jacketZip from "./qamsala/jacket_zip";
import weightSize from "./qamsala/weight_size";
import fabricSheer from "./shal/fabric_sheer";
import silkTouch from "./shal/silk_touch";
import bearOutfits from "./shibr/bear_outfits";
import handSpans from "./shibr/hand_spans";

export const t7Sections = lookSections(dressSpin, hemLength, jacketZip, weightSize, bearOutfits, handSpans, silkTouch, fabricSheer);
