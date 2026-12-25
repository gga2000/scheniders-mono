import type { LookPack } from "../../types";
import { lapisGrid } from "./card";
import { LapisFooter } from "./footer.lazy";
import { LapisHeader } from "./header.lazy";

export const lapisLook: LookPack = {
  grids: { t1_lapis: lapisGrid },
  headers: { t1_lapis: LapisHeader },
  footers: { t1_lapis: LapisFooter },
};
