import { lookSections, type LookPack } from "../../types";
import { outfitGrid } from "./card";
import categoryLines from "./category_lines";
import { OutfitFooter } from "./footer.lazy";
import { OutfitHeader } from "./header.lazy";
import outfitBuilder from "./outfit_builder";
import outfitScene from "./outfit_scene";

export const outfitLook: LookPack = {
  sections: lookSections(outfitBuilder, categoryLines, outfitScene),
  grids: { t1_outfit: outfitGrid },
  headers: { t1_outfit: OutfitHeader },
  footers: { t1_outfit: OutfitFooter },
};
