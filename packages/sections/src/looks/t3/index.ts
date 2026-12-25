import { lookSections, type LookPack } from "../types";
import photoAsk from "./photo_ask";
import productStage from "./product_stage";
import productStory from "./product_story";
import ageNumerals from "./blocks/age_numerals";
import { blocksGrid } from "./blocks/card";
import { BlocksFooter, BlocksHeader } from "./blocks/chrome.lazy";
import letterBlocks from "./blocks/letter_blocks";
import { dawnGrid } from "./dawn/card";
import { DawnFooter, DawnHeader } from "./dawn/chrome.lazy";
import routineSwitch from "./dawn/routine_switch";
import textureWords from "./dawn/texture_words";
import { mistGrid } from "./mist/card";
import { MistFooter, MistHeader } from "./mist/chrome.lazy";
import perfumeBottle from "./mist/perfume_bottle";
import perfumeStory from "./mist/perfume_story";
import scentMoments from "./mist/scent_moments";
import sunnyBand from "./mist/sunny_band";
import { quiltGrid } from "./quilt/card";
import { QuiltFooter, QuiltHeader } from "./quilt/chrome.lazy";
import patchQuilt from "./quilt/patch_quilt";
import stageTape from "./quilt/stage_tape";
import blisterPack from "./shelf/blister_pack";
import { shelfGrid } from "./shelf/card";
import { ShelfFooter, ShelfHeader } from "./shelf/chrome.lazy";

export const t3Looks: LookPack = {
  sections: lookSections(photoAsk, productStage, productStory, routineSwitch, textureWords, perfumeBottle, scentMoments, perfumeStory, sunnyBand, blisterPack, patchQuilt, stageTape, letterBlocks, ageNumerals),
  grids: { t3_dawn: dawnGrid, t3_mist: mistGrid, t3_shelf: shelfGrid, t3_quilt: quiltGrid, t3_blocks: blocksGrid },
  headers: { t3_dawn: DawnHeader, t3_mist: MistHeader, t3_shelf: ShelfHeader, t3_quilt: QuiltHeader, t3_blocks: BlocksHeader },
  footers: { t3_dawn: DawnFooter, t3_mist: MistFooter, t3_shelf: ShelfFooter, t3_quilt: QuiltFooter, t3_blocks: BlocksFooter },
};
