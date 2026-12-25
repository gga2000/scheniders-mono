import { lookSections } from "../types";
import pileDig from "./lakta/pile_dig";
import priceBaskets from "./lakta/price_baskets";
import dressSpin from "./nafnuf/dress_spin";
import hemLength from "./nafnuf/hem_length";
import jacketZip from "./qamsala/jacket_zip";
import weightSize from "./qamsala/weight_size";
import fabricSheer from "./shal/fabric_sheer";
import silkTouch from "./shal/silk_touch";
import bearOutfits from "./shibr/bear_outfits";
import handSpans from "./shibr/hand_spans";

export const t7Sections = lookSections(dressSpin, hemLength, jacketZip, weightSize, bearOutfits, handSpans, silkTouch, fabricSheer, pileDig, priceBaskets);
