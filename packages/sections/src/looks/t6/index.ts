import type { LookPack } from "../types";
import { ghurzaGrid } from "./ghurza/card";
import { GhurzaFooter, GhurzaHeader } from "./ghurza/chrome.lazy";
import { hawaGrid } from "./hawa/card";
import { HawaFooter, HawaHeader } from "./hawa/chrome.lazy";
import { kashtaGrid } from "./kashta/card";
import { KashtaFooter, KashtaHeader } from "./kashta/chrome.lazy";
import { sandanaGrid } from "./sandana/card";
import { SandanaFooter, SandanaHeader } from "./sandana/chrome.lazy";
import { sangeenGrid } from "./sangeen/card";
import { SangeenFooter, SangeenHeader } from "./sangeen/chrome.lazy";

export const t6Looks: LookPack = {
  grids: { t6_sangeen: sangeenGrid, t6_ghurza: ghurzaGrid, t6_sandana: sandanaGrid, t6_hawa: hawaGrid, t6_kashta: kashtaGrid },
  headers: { t6_sangeen: SangeenHeader, t6_ghurza: GhurzaHeader, t6_sandana: SandanaHeader, t6_hawa: HawaHeader, t6_kashta: KashtaHeader },
  headerOverHero: { t6_sangeen: "tea_strength", t6_ghurza: "stitch_name", t6_sandana: "water_grow", t6_hawa: "hold_ride", t6_kashta: "camp_hours" },
  footers: { t6_sangeen: SangeenFooter, t6_ghurza: GhurzaFooter, t6_sandana: SandanaFooter, t6_hawa: HawaFooter, t6_kashta: KashtaFooter },
};
