import type { LookPack } from "../../types";
import { trackGrid } from "./card";
import { TrackOrders } from "./orders";
import { TrackFooter, TrackHeader } from "./shop.lazy";
import { TrackThanks } from "./thanks";
import { TrackPitch } from "./tracker";

export const trackLook: LookPack = {
  grids: { t1_track: trackGrid },
  headers: { t1_track: TrackHeader },
  footers: { t1_track: TrackFooter },
  orders: { t1_track: TrackOrders },
  scenes: { thanks: { t1_track: TrackThanks }, track: { t1_track: TrackPitch } },
};
