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
import { galleryGrid } from "./gallery/card";
import { GalleryFooter, GalleryHeader } from "./gallery/chrome.lazy";
import galleryHalls from "./gallery/gallery_halls";
import torchNotes from "./gallery/torch_notes";
import { quiltGrid } from "./quilt/card";
import { QuiltFooter, QuiltHeader } from "./quilt/chrome.lazy";
import patchQuilt from "./quilt/patch_quilt";
import stageTape from "./quilt/stage_tape";
import blisterPack from "./shelf/blister_pack";
import { shelfGrid } from "./shelf/card";
import { ShelfFooter, ShelfHeader } from "./shelf/chrome.lazy";
import shelfRows from "./shelf/shelf_rows";

export const t3Looks: LookPack = {
  sections: lookSections(photoAsk, productStage, productStory, routineSwitch, textureWords, galleryHalls, torchNotes, blisterPack, shelfRows, patchQuilt, stageTape, letterBlocks, ageNumerals),
  grids: { t3_dawn: dawnGrid, t3_gallery: galleryGrid, t3_shelf: shelfGrid, t3_quilt: quiltGrid, t3_blocks: blocksGrid },
  headers: { t3_dawn: DawnHeader, t3_gallery: GalleryHeader, t3_shelf: ShelfHeader, t3_quilt: QuiltHeader, t3_blocks: BlocksHeader },
  footers: { t3_dawn: DawnFooter, t3_gallery: GalleryFooter, t3_shelf: ShelfFooter, t3_quilt: QuiltFooter, t3_blocks: BlocksFooter },
};
