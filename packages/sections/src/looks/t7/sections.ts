import { lookSections } from "../types";
import dressSpin from "./nafnuf/dress_spin";
import hemLength from "./nafnuf/hem_length";
import jacketZip from "./qamsala/jacket_zip";
import weightSize from "./qamsala/weight_size";

export const t7Sections = lookSections(dressSpin, hemLength, jacketZip, weightSize);
