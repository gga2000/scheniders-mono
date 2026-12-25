// Titles in these looks' heavy letters, as large as their place allows. A
// shop writes in Arabic or in Latin letters whatever language the page is
// in, and the Latin ones come out wider.

import { largestType } from "../t6/type-size";

const LATIN = /[A-Za-z]/;

/** How much wider a look's title letters are than the measured ones. */
export type Stretch = readonly [arabic: number, latin: number];
export const CAIRO: Stretch = [1.06, 1];
export const MADA: Stretch = [1.04, 1.03];
export const RUBIK: Stretch = [1, 1.2];
export const TAKKA: Stretch = [1.04, 1.1];
export const VAZIR: Stretch = [0.95, 1.08];

export const titleType = (text: string, place: { wide: string; high: string; leading: number }, [arabic, latin]: Stretch): string =>
  largestType(text, { ...place, stretch: LATIN.test(text) ? latin : arabic });
