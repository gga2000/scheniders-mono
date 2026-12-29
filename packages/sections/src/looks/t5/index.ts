import type { LookPack } from "../types";
import { deechGrid } from "./deech/card";
import { DeechFooter, DeechHeader } from "./deech/chrome.lazy";
import { foamGrid } from "./foam/card";
import { FoamFooter, FoamHeader } from "./foam/chrome.lazy";
import { ghatsaGrid } from "./ghatsa/card";
import { GhatsaFooter, GhatsaHeader } from "./ghatsa/chrome.lazy";
import { ironGrid } from "./iron/card";
import { IronFooter, IronHeader } from "./iron/chrome.lazy";
import { lensGrid } from "./lens/card";
import { LensFooter, LensHeader } from "./lens/chrome.lazy";
import { misamGrid } from "./misam/card";
import { MisamFooter, MisamHeader } from "./misam/chrome.lazy";
import { pawGrid } from "./paw/card";
import { PawFooter, PawHeader } from "./paw/chrome.lazy";

/** Eyewear, pets, gym gear, men's grooming and watches. */
export const t5Looks: LookPack = {
  grids: { t5_lens: lensGrid, t5_paw: pawGrid, t5_iron: ironGrid, t5_foam: foamGrid, t5_deech: deechGrid, t5_ghatsa: ghatsaGrid, t5_misam: misamGrid },
  headers: { t5_lens: LensHeader, t5_paw: PawHeader, t5_iron: IronHeader, t5_foam: FoamHeader, t5_deech: DeechHeader, t5_ghatsa: GhatsaHeader, t5_misam: MisamHeader },
  footers: { t5_lens: LensFooter, t5_paw: PawFooter, t5_iron: IronFooter, t5_foam: FoamFooter, t5_deech: DeechFooter, t5_ghatsa: GhatsaFooter, t5_misam: MisamFooter },
};
