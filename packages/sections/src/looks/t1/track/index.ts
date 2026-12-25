import type { LookPack } from "../../types";
import { TrackCard, TrackCategoryHead, TrackHeading } from "./card";
import { TrackFooter } from "./footer.lazy";
import { GRID_COLUMNS } from "./grid.css";
import { TrackHeader } from "./header.lazy";

export const trackLook: LookPack = {
  grids: {
    t1_track: {
      Card: TrackCard,
      gridClassName: GRID_COLUMNS,
      boxClassName: "tk-gridbox",
      Heading: TrackHeading,
      CategoryHead: TrackCategoryHead,
    },
  },
  headers: { t1_track: TrackHeader },
  footers: { t1_track: TrackFooter },
};
