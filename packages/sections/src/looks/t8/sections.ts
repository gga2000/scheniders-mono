import { lookSections } from "../types";
import productSet from "./product_set";
import feedNote from "./dugma/feed_note";
import pressDrop from "./dugma/press_drop";
import howLong from "./fuse/how_long";
import powerBack from "./fuse/power_back";
import quietStreet from "./sammia/quiet_street";
import soundUp from "./sammia/sound_up";
import laptopInside from "./shasha/laptop_inside";
import laptopOpen from "./shasha/laptop_open";
import coverSpin from "./takka/cover_spin";
import phoneMatch from "./takka/phone_match";

export const t8Sections = lookSections(productSet, coverSpin, phoneMatch, laptopOpen, laptopInside, soundUp, quietStreet, powerBack, howLong, pressDrop, feedNote);
