import type { LookPack } from "../../types";
import { outfitGrid } from "./card";
import { OutfitFooter } from "./footer.lazy";
import { OutfitHeader } from "./header.lazy";

export const outfitLook: LookPack = {
  grids: { t1_outfit: outfitGrid },
  headers: { t1_outfit: OutfitHeader },
  footers: { t1_outfit: OutfitFooter },
};
