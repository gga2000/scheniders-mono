import { lookSections, type LookPack } from "../types";
import { ghurzaGrid } from "./ghurza/card";
import { GhurzaFooter, GhurzaHeader } from "./ghurza/chrome.lazy";
import stitchName from "./ghurza/stitch_name";
import yarnBands from "./ghurza/yarn_bands";
import productScene from "./product_scene";
import { sangeenGrid } from "./sangeen/card";
import { SangeenFooter, SangeenHeader } from "./sangeen/chrome.lazy";
import cupCount from "./sangeen/cup_count";
import teaStrength from "./sangeen/tea_strength";

export const t6Looks: LookPack = {
  sections: lookSections(productScene, teaStrength, cupCount, stitchName, yarnBands),
  grids: { t6_sangeen: sangeenGrid, t6_ghurza: ghurzaGrid },
  headers: { t6_sangeen: SangeenHeader, t6_ghurza: GhurzaHeader },
  footers: { t6_sangeen: SangeenFooter, t6_ghurza: GhurzaFooter },
};
