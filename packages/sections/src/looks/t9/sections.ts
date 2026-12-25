import { lookSections } from "../types";
import handSwatch from "./humra/hand_swatch";
import lipstickWall from "./humra/lipstick_wall";
import charmRail from "./janta/charm_rail";
import zipOpen from "./janta/zip_open";
import potLid from "./jidir/pot_lid";
import stoveKnob from "./jidir/stove_knob";
import braidSet from "./khusla/braid_set";
import hairPart from "./khusla/hair_part";
import giftBox from "./qardeela/gift_box";
import ribbonPull from "./qardeela/ribbon_pull";

export const t9Sections = lookSections(lipstickWall, handSwatch, hairPart, braidSet, potLid, stoveKnob, ribbonPull, giftBox, zipOpen, charmRail);
