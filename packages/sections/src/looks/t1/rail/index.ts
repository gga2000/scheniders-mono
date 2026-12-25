import type { LookPack } from "../../types";
import { railGrid } from "./grid";
import { RailHeader } from "./header.lazy";
import { RailFooter } from "./footer.lazy";

export const railLook: LookPack = {
  grids: { t1_rail: railGrid },
  headers: { t1_rail: RailHeader },
  footers: { t1_rail: RailFooter },
};
