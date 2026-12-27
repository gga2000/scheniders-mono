import { lookSections } from "../types";
import bigFacts from "./big_facts";
import wakeHour from "./deech/wake_hour";
import wakeRooster from "./deech/wake_rooster";
import beardLength from "./foam/beard_length";
import foamShave from "./foam/foam_shave";
import dropWatch from "./ghatsa/drop_watch";
import waterDepth from "./ghatsa/water_depth";
import loadBar from "./iron/load_bar";
import muscleMap from "./iron/muscle_map";
import frameNumbers from "./lens/frame_numbers";
import lensColours from "./lens/lens_colours";
import sunGlasses from "./lens/sun_glasses";
import turnWrist from "./misam/turn_wrist";
import whoWants from "./misam/who_wants";
import feedDays from "./paw/feed_days";
import petDoors from "./paw/pet_doors";
import strokePet from "./paw/stroke_pet";

export const t5Sections = lookSections(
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
  wakeRooster,
  wakeHour,
  dropWatch,
  waterDepth,
  turnWrist,
  whoWants,
  bigFacts,
);
