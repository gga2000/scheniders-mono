import { lookSections, type LookPack } from "../../types";
import { lapisGrid } from "./card";
import { LapisFooter } from "./footer.lazy";
import { LapisHeader } from "./header.lazy";
import jewel_tray from "./jewel_tray";
import piece_facts from "./piece_facts";
import velvet_moment from "./velvet_moment";

export const lapisLook: LookPack = {
  sections: lookSections(jewel_tray, velvet_moment, piece_facts),
  grids: { t1_lapis: lapisGrid },
  headers: { t1_lapis: LapisHeader },
  footers: { t1_lapis: LapisFooter },
};
