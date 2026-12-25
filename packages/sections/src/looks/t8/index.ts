import type { LookPack } from "../types";
import { fuseGrid } from "./fuse/card";
import { FuseFooter, FuseHeader } from "./fuse/chrome.lazy";
import { sammiaGrid } from "./sammia/card";
import { SammiaFooter, SammiaHeader } from "./sammia/chrome.lazy";
import { shashaGrid } from "./shasha/card";
import { ShashaFooter, ShashaHeader } from "./shasha/chrome.lazy";
import { takkaGrid } from "./takka/card";
import { TakkaFooter, TakkaHeader } from "./takka/chrome.lazy";

export const t8Looks: LookPack = {
  grids: { t8_takka: takkaGrid, t8_shasha: shashaGrid, t8_sammia: sammiaGrid, t8_fuse: fuseGrid },
  headers: { t8_takka: TakkaHeader, t8_shasha: ShashaHeader, t8_sammia: SammiaHeader, t8_fuse: FuseHeader },
  footers: { t8_takka: TakkaFooter, t8_shasha: ShashaFooter, t8_sammia: SammiaFooter, t8_fuse: FuseFooter },
};
