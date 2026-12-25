import type { LookPack } from "../types";
import { nafnufGrid } from "./nafnuf/card";
import { NafnufFooter, NafnufHeader } from "./nafnuf/chrome.lazy";
import { qamsalaGrid } from "./qamsala/card";
import { QamsalaFooter, QamsalaHeader } from "./qamsala/chrome.lazy";
import { shalGrid } from "./shal/card";
import { ShalFooter, ShalHeader } from "./shal/chrome.lazy";
import { shibrGrid } from "./shibr/card";
import { ShibrFooter, ShibrHeader } from "./shibr/chrome.lazy";

export const t7Looks: LookPack = {
  grids: { t7_nafnuf: nafnufGrid, t7_qamsala: qamsalaGrid, t7_shibr: shibrGrid, t7_shal: shalGrid },
  headers: { t7_nafnuf: NafnufHeader, t7_qamsala: QamsalaHeader, t7_shibr: ShibrHeader, t7_shal: ShalHeader },
  footers: { t7_nafnuf: NafnufFooter, t7_qamsala: QamsalaFooter, t7_shibr: ShibrFooter, t7_shal: ShalFooter },
};
