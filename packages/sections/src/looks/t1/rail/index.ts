import { lookSections, type LookPack } from "../../types";
import clothes_rail from "./clothes_rail";
import photo_passage from "./photo_passage";
import length_guide from "./length_guide";
import { railGrid } from "./grid";
import { RailHeader } from "./header.lazy";
import { RailFooter } from "./footer.lazy";

export const railLook: LookPack = {
  sections: lookSections(clothes_rail, photo_passage, length_guide),
  grids: { t1_rail: railGrid },
  headers: { t1_rail: RailHeader },
  footers: { t1_rail: RailFooter },
};
