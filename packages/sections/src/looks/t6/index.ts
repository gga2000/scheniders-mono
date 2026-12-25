import { lookSections, type LookPack } from "../types";
import productScene from "./product_scene";
import { sangeenGrid } from "./sangeen/card";
import { SangeenFooter, SangeenHeader } from "./sangeen/chrome.lazy";
import cupCount from "./sangeen/cup_count";
import teaStrength from "./sangeen/tea_strength";

export const t6Looks: LookPack = {
  sections: lookSections(productScene, teaStrength, cupCount),
  grids: { t6_sangeen: sangeenGrid },
  headers: { t6_sangeen: SangeenHeader },
  footers: { t6_sangeen: SangeenFooter },
};
