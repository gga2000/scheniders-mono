import { lookSections } from "../types";
import handSwatch from "./humra/hand_swatch";
import lipstickWall from "./humra/lipstick_wall";
import potLid from "./jidir/pot_lid";
import stoveKnob from "./jidir/stove_knob";
import braidSet from "./khusla/braid_set";
import hairPart from "./khusla/hair_part";

export const t9Sections = lookSections(lipstickWall, handSwatch, hairPart, braidSet, potLid, stoveKnob);
