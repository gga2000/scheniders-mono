// The Lapis look («لازورد»): jewellery and watches on blue velvet, seen
// through a jeweller's magnifying glass.

import type { LookPack } from "../../types";
import { lapisGrid } from "./card";
import { LapisOrders } from "./orders";
import { LapisFooter, LapisHeader } from "./shop.lazy";

export const lapisLook: LookPack = {
  grids: { t1_lapis: lapisGrid },
  headers: { t1_lapis: LapisHeader },
  footers: { t1_lapis: LapisFooter },
  orders: { t1_lapis: LapisOrders },
};
