import type { LookPack } from "../../types";
import { trackGrid } from "./card";
import { TrackFooter, TrackHeader } from "./shop.lazy";

export const trackLook: LookPack = {
  grids: { t1_track: trackGrid },
  headers: { t1_track: TrackHeader },
  footers: { t1_track: TrackFooter },
};
