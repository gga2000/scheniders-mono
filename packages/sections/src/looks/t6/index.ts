import { lookSections, type LookPack } from "../types";
import { ghurzaGrid } from "./ghurza/card";
import { GhurzaFooter, GhurzaHeader } from "./ghurza/chrome.lazy";
import stitchName from "./ghurza/stitch_name";
import yarnBands from "./ghurza/yarn_bands";
import { hawaGrid } from "./hawa/card";
import { HawaFooter, HawaHeader } from "./hawa/chrome.lazy";
import holdRide from "./hawa/hold_ride";
import wheelSize from "./hawa/wheel_size";
import campHours from "./kashta/camp_hours";
import { kashtaGrid } from "./kashta/card";
import { KashtaFooter, KashtaHeader } from "./kashta/chrome.lazy";
import packList from "./kashta/pack_list";
import productScene from "./product_scene";
import { sandanaGrid } from "./sandana/card";
import { SandanaFooter, SandanaHeader } from "./sandana/chrome.lazy";
import lightSpots from "./sandana/light_spots";
import waterGrow from "./sandana/water_grow";
import { sangeenGrid } from "./sangeen/card";
import { SangeenFooter, SangeenHeader } from "./sangeen/chrome.lazy";
import cupCount from "./sangeen/cup_count";
import teaStrength from "./sangeen/tea_strength";

export const t6Looks: LookPack = {
  sections: lookSections(productScene, teaStrength, cupCount, stitchName, yarnBands, waterGrow, lightSpots, holdRide, wheelSize, campHours, packList),
  grids: { t6_sangeen: sangeenGrid, t6_ghurza: ghurzaGrid, t6_sandana: sandanaGrid, t6_hawa: hawaGrid, t6_kashta: kashtaGrid },
  headers: { t6_sangeen: SangeenHeader, t6_ghurza: GhurzaHeader, t6_sandana: SandanaHeader, t6_hawa: HawaHeader, t6_kashta: KashtaHeader },
  footers: { t6_sangeen: SangeenFooter, t6_ghurza: GhurzaFooter, t6_sandana: SandanaFooter, t6_hawa: HawaFooter, t6_kashta: KashtaFooter },
};
