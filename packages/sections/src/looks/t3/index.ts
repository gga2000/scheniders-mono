import type { LookPack } from "../types";
import { blocksGrid } from "./blocks/card";
import { BlocksFooter, BlocksHeader } from "./blocks/chrome.lazy";
import { dawnGrid } from "./dawn/card";
import { DawnFooter, DawnHeader } from "./dawn/chrome.lazy";
import { mistGrid } from "./mist/card";
import { MistFooter, MistHeader } from "./mist/chrome.lazy";
import { quiltGrid } from "./quilt/card";
import { QuiltFooter, QuiltHeader } from "./quilt/chrome.lazy";
import { shelfGrid } from "./shelf/card";
import { ShelfFooter, ShelfHeader } from "./shelf/chrome.lazy";

export const t3Looks: LookPack = {
  grids: { t3_dawn: dawnGrid, t3_mist: mistGrid, t3_shelf: shelfGrid, t3_quilt: quiltGrid, t3_blocks: blocksGrid },
  headers: { t3_dawn: DawnHeader, t3_mist: MistHeader, t3_shelf: ShelfHeader, t3_quilt: QuiltHeader, t3_blocks: BlocksHeader },
  headerOverHero: { t3_dawn: "routine_switch", t3_mist: "perfume_bottle" },
  footers: { t3_dawn: DawnFooter, t3_mist: MistFooter, t3_shelf: ShelfFooter, t3_quilt: QuiltFooter, t3_blocks: BlocksFooter },
};
