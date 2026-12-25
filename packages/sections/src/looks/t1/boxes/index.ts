// The Boxes look («علبة»): every product lives in a shoe box.

import type { LookPack } from "../../types";
import { boxesGrid } from "./card";
import { BoxesOrders } from "./orders";
import { BoxesFooter, BoxesHeader } from "./shop.lazy";

export const boxesLook: LookPack = {
  grids: { t1_boxes: boxesGrid },
  headers: { t1_boxes: BoxesHeader },
  footers: { t1_boxes: BoxesFooter },
  orders: { t1_boxes: BoxesOrders },
};
