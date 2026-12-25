import { lookSections, type LookPack } from "../types";
import bigFacts from "./big_facts";
import { dialGrid } from "./dial/card";
import { DialFooter, DialHeader } from "./dial/chrome.lazy";
import crownDial from "./dial/crown_dial";
import minuteStory from "./dial/minute_story";
import wristRing from "./dial/wrist_ring";
import beardLength from "./foam/beard_length";
import { foamGrid } from "./foam/card";
import { FoamFooter, FoamHeader } from "./foam/chrome.lazy";
import foamShave from "./foam/foam_shave";
import { ironGrid } from "./iron/card";
import { IronFooter, IronHeader } from "./iron/chrome.lazy";
import loadBar from "./iron/load_bar";
import muscleMap from "./iron/muscle_map";
import { lensGrid } from "./lens/card";
import { LensFooter, LensHeader } from "./lens/chrome.lazy";
import frameNumbers from "./lens/frame_numbers";
import lensColours from "./lens/lens_colours";
import sunGlasses from "./lens/sun_glasses";
import { pawGrid } from "./paw/card";
import { PawFooter, PawHeader } from "./paw/chrome.lazy";
import feedDays from "./paw/feed_days";
import petDoors from "./paw/pet_doors";
import strokePet from "./paw/stroke_pet";

/** Watches, eyewear, pets, gym gear and men's grooming. */
export const t5Looks: LookPack = {
  sections: lookSections(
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
  ),
  grids: { t5_dial: dialGrid, t5_lens: lensGrid, t5_paw: pawGrid, t5_iron: ironGrid, t5_foam: foamGrid },
  headers: { t5_dial: DialHeader, t5_lens: LensHeader, t5_paw: PawHeader, t5_iron: IronHeader, t5_foam: FoamHeader },
  footers: { t5_dial: DialFooter, t5_lens: LensFooter, t5_paw: PawFooter, t5_iron: IronFooter, t5_foam: FoamFooter },
};
