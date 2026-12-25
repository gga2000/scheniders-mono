import { lookSections, type LookPack } from "../../types";
import { TrackCard, TrackCategoryHead, TrackHeading } from "./card";
import categoryLanes from "./category_lanes";
import { TrackFooter } from "./footer.lazy";
import { GRID_COLUMNS } from "./grid.css";
import { TrackHeader } from "./header.lazy";
import sizeLanes from "./size_lanes";
import trackPhoto from "./track_photo";

export const trackLook: LookPack = {
  sections: lookSections(sizeLanes, trackPhoto, categoryLanes),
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
