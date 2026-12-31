// The Boxes look («علبة»): every product lives in a shoe box.

import type { LookPack } from "../../types";
import { Packed } from "../packed.lazy";
import { boxesGrid } from "./card";
import { BoxesOrders } from "./orders";
import { BoxesFooter, BoxesHeader } from "./shop.lazy";

export const boxesLook: LookPack = {
  grids: { t1_boxes: boxesGrid },
  headers: { t1_boxes: BoxesHeader },
  footers: { t1_boxes: BoxesFooter },
  orders: { t1_boxes: BoxesOrders },
  scenes: { order: { t1_boxes: Packed } },
  linePhotos: {
    t1_boxes: {
      alone: "(min-width:1024px) 46rem, (min-width:640px) 36rem, 100vw",
      first: "(min-width:1024px) 34vw, (min-width:640px) 36rem, 100vw",
      rest: "(min-width:1024px) 34vw, 7rem",
    },
  },
  titleShapes: { track: { t1_boxes: 1.6 } },
};
