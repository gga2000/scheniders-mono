import { lookSections } from "../types";
import bigFacts from "./big_facts";
import crownDial from "./dial/crown_dial";
import minuteStory from "./dial/minute_story";
import wristRing from "./dial/wrist_ring";
import beardLength from "./foam/beard_length";
import foamShave from "./foam/foam_shave";
import loadBar from "./iron/load_bar";
import muscleMap from "./iron/muscle_map";
import frameNumbers from "./lens/frame_numbers";
import lensColours from "./lens/lens_colours";
import sunGlasses from "./lens/sun_glasses";
import feedDays from "./paw/feed_days";
import petDoors from "./paw/pet_doors";
import strokePet from "./paw/stroke_pet";

export const t5Sections = lookSections(
  crownDial,
  wristRing,
  minuteStory,
  sunGlasses,
  lensColours,
  frameNumbers,
  strokePet,
  petDoors,
  feedDays,
  loadBar,
  muscleMap,
  foamShave,
  beardLength,
  bigFacts,
);
