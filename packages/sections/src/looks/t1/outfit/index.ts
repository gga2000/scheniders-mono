import type { LookPack } from "../../types";
import { outfitGrid } from "./card";
import { OutfitFooter, OutfitHeader } from "./shop.lazy";
import { OutfitOrders } from "./orders";

export const outfitLook: LookPack = {
  grids: { t1_outfit: outfitGrid },
  headers: { t1_outfit: OutfitHeader },
  footers: { t1_outfit: OutfitFooter },
  orders: { t1_outfit: OutfitOrders },
};
