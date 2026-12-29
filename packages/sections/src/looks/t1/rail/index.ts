// The abaya look («تعليقة»): a brass rail on a plaster wall in the sun.

import type { LookPack } from "../../types";
import { railGrid } from "./card";
import { RailOrders } from "./orders";
import { RailFooter, RailHeader } from "./shop.lazy";

export const railLook: LookPack = {
  grids: { t1_rail: railGrid },
  headers: { t1_rail: RailHeader },
  footers: { t1_rail: RailFooter },
  orders: { t1_rail: RailOrders },
};
