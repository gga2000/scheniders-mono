import type { LookPack } from "../../types";
import { trackGrid } from "./card";
import { TrackOrders } from "./orders";
import { TrackFooter, TrackHeader } from "./shop.lazy";
import { TrackThanks } from "./thanks";

export const trackLook: LookPack = {
  grids: { t1_track: trackGrid },
  headers: { t1_track: TrackHeader },
  footers: { t1_track: TrackFooter },
  orders: { t1_track: TrackOrders },
  thanks: { t1_track: TrackThanks },
};
