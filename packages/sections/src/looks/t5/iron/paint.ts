// Old cream paint, chipped here and there: the store's figures and its name
// wear it, and what lies behind them shows where it came off.

import { photosOf } from "../scene";

const paint = photosOf("t5_iron")("paint");

/** Declarations that fill letters with the paint, at the size given. */
export const painted = (size: string, place = "50% 45%") =>
  `color:transparent;background:url(${paint}) ${place}/${size};-webkit-background-clip:text;background-clip:text`;
