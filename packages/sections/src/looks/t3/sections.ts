import { lookSections } from "../types";
import ageNumerals from "./blocks/age_numerals";
import letterBlocks from "./blocks/letter_blocks";
import routineSwitch from "./dawn/routine_switch";
import textureWords from "./dawn/texture_words";
import perfumeBottle from "./mist/perfume_bottle";
import perfumeStory from "./mist/perfume_story";
import scentMoments from "./mist/scent_moments";
import sunnyBand from "./mist/sunny_band";
import photoAsk from "./photo_ask";
import productStage from "./product_stage";
import productStory from "./product_story";
import patchQuilt from "./quilt/patch_quilt";
import stageTape from "./quilt/stage_tape";
import blisterPack from "./shelf/blister_pack";

export const t3Sections = lookSections(
  photoAsk,
  productStage,
  productStory,
  routineSwitch,
  textureWords,
  perfumeBottle,
  scentMoments,
  perfumeStory,
  sunnyBand,
  blisterPack,
  patchQuilt,
  stageTape,
  letterBlocks,
  ageNumerals,
);
