import type { LookPack } from "../types";
import { takkaGrid } from "./takka/card";
import { TakkaFooter, TakkaHeader } from "./takka/chrome.lazy";

export const t8Looks: LookPack = {
  grids: { t8_takka: takkaGrid },
  headers: { t8_takka: TakkaHeader },
  footers: { t8_takka: TakkaFooter },
};
