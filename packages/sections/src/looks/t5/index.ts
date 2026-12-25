import type { LookPack } from "../types";
import { dialGrid } from "./dial/card";
import { DialFooter, DialHeader } from "./dial/chrome.lazy";
import { foamGrid } from "./foam/card";
import { FoamFooter, FoamHeader } from "./foam/chrome.lazy";
import { ironGrid } from "./iron/card";
import { IronFooter, IronHeader } from "./iron/chrome.lazy";
import { lensGrid } from "./lens/card";
import { LensFooter, LensHeader } from "./lens/chrome.lazy";
import { pawGrid } from "./paw/card";
import { PawFooter, PawHeader } from "./paw/chrome.lazy";

/** Watches, eyewear, pets, gym gear and men's grooming. */
export const t5Looks: LookPack = {
  grids: { t5_dial: dialGrid, t5_lens: lensGrid, t5_paw: pawGrid, t5_iron: ironGrid, t5_foam: foamGrid },
  headers: { t5_dial: DialHeader, t5_lens: LensHeader, t5_paw: PawHeader, t5_iron: IronHeader, t5_foam: FoamHeader },
  footers: { t5_dial: DialFooter, t5_lens: LensFooter, t5_paw: PawFooter, t5_iron: IronFooter, t5_foam: FoamFooter },
};
