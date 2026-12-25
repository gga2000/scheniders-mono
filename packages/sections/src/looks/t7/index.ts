import type { LookPack } from "../types";
import { nafnufGrid } from "./nafnuf/card";
import { NafnufFooter, NafnufHeader } from "./nafnuf/chrome.lazy";
import { qamsalaGrid } from "./qamsala/card";
import { QamsalaFooter, QamsalaHeader } from "./qamsala/chrome.lazy";

export const t7Looks: LookPack = {
  grids: { t7_nafnuf: nafnufGrid, t7_qamsala: qamsalaGrid },
  headers: { t7_nafnuf: NafnufHeader, t7_qamsala: QamsalaHeader },
  footers: { t7_nafnuf: NafnufFooter, t7_qamsala: QamsalaFooter },
};
