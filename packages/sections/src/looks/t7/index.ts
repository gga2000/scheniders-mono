import type { LookPack } from "../types";
import { nafnufGrid } from "./nafnuf/card";
import { NafnufFooter, NafnufHeader } from "./nafnuf/chrome.lazy";

export const t7Looks: LookPack = {
  grids: { t7_nafnuf: nafnufGrid },
  headers: { t7_nafnuf: NafnufHeader },
  footers: { t7_nafnuf: NafnufFooter },
};
