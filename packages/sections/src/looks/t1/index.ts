import type { LookPack } from "../types";
import { outfitLook } from "./outfit";
import { boxesLook } from "./boxes";
import { lapisLook } from "./lapis";
import { railLook } from "./rail";
import { trackLook } from "./track";

const LOOKS: LookPack[] = [outfitLook, boxesLook, lapisLook, railLook, trackLook];

export const t1Looks: LookPack = {
  sections: LOOKS.flatMap((l) => l.sections),
  grids: Object.assign({}, ...LOOKS.map((l) => l.grids)),
  headers: Object.assign({}, ...LOOKS.map((l) => l.headers)),
  footers: Object.assign({}, ...LOOKS.map((l) => l.footers)),
};
