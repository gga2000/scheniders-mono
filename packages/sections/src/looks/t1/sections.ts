import { lookSections } from "../types";
import outfitBuilder from "./outfit/outfit_builder";
import categoryLines from "./outfit/category_lines";
import outfitScene from "./outfit/outfit_scene";
import boxStack from "./boxes/box_stack";
import boxLids from "./boxes/box_lids";
import boxInside from "./boxes/box_inside";
import jewel_tray from "./lapis/jewel_tray";
import jewel_mirror from "./lapis/jewel_mirror";
import velvet_moment from "./lapis/velvet_moment";
import piece_facts from "./lapis/piece_facts";
import clothes_rail from "./rail/clothes_rail";
import photo_passage from "./rail/photo_passage";
import length_guide from "./rail/length_guide";
import goal_shot from "./track/goal_shot";
import shirt_number from "./track/shirt_number";
import sizeLanes from "./track/size_lanes";
import trackPhoto from "./track/track_photo";
import categoryLanes from "./track/category_lanes";
import pieceStage from "./piece_stage";
import pieceWords from "./piece_words";

export const t1Sections = lookSections(
  outfitBuilder,
  categoryLines,
  outfitScene,
  boxStack,
  boxLids,
  boxInside,
  jewel_tray,
  jewel_mirror,
  velvet_moment,
  piece_facts,
  clothes_rail,
  photo_passage,
  length_guide,
  goal_shot,
  shirt_number,
  sizeLanes,
  trackPhoto,
  categoryLanes,
  pieceStage,
  pieceWords,
);
