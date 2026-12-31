// The Lapis look («لازورد»): jewellery and watches on blue velvet, seen
// through a jeweller's magnifying glass.

import type { LookPack } from "../../types";
import { Packed } from "../packed.lazy";
import { lapisGrid } from "./card";
import { LapisOrders } from "./orders";
import { LapisFooter, LapisHeader } from "./shop.lazy";

export const lapisLook: LookPack = {
  grids: { t1_lapis: lapisGrid },
  headers: { t1_lapis: LapisHeader },
  footers: { t1_lapis: LapisFooter },
  orders: { t1_lapis: LapisOrders },
  scenes: { order: { t1_lapis: Packed } },
  titleShapes: { thanks: { t1_lapis: 1.3 }, track: { t1_lapis: 1.3 } },
  linePhotos: {
    t1_lapis: {
      alone: "(min-width:1024px) 46vw, 80vw",
      first: "(min-width:1024px) 34vw, (min-width:640px) 17rem, 50vw",
      rest: "(min-width:1024px) 34vw, (min-width:640px) 17rem, 50vw",
    },
  },
};
