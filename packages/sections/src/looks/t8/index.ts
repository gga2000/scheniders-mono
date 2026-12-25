import type { LookPack } from "../types";
import { shashaGrid } from "./shasha/card";
import { ShashaFooter, ShashaHeader } from "./shasha/chrome.lazy";
import { takkaGrid } from "./takka/card";
import { TakkaFooter, TakkaHeader } from "./takka/chrome.lazy";

export const t8Looks: LookPack = {
  grids: { t8_takka: takkaGrid, t8_shasha: shashaGrid },
  headers: { t8_takka: TakkaHeader, t8_shasha: ShashaHeader },
  footers: { t8_takka: TakkaFooter, t8_shasha: ShashaFooter },
};
