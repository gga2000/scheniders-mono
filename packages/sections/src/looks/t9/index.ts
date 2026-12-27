import type { LookPack } from "../types";
import { humraGrid } from "./humra/card";
import { HumraFooter, HumraHeader } from "./humra/chrome.lazy";
import { jantaGrid } from "./janta/card";
import { JantaFooter, JantaHeader } from "./janta/chrome.lazy";
import { jidirGrid } from "./jidir/card";
import { JidirFooter, JidirHeader } from "./jidir/chrome.lazy";
import { khuslaGrid } from "./khusla/card";
import { KhuslaFooter, KhuslaHeader } from "./khusla/chrome.lazy";
import { qardeelaGrid } from "./qardeela/card";
import { QardeelaFooter, QardeelaHeader } from "./qardeela/chrome.lazy";

export const t9Looks: LookPack = {
  grids: { t9_humra: humraGrid, t9_khusla: khuslaGrid, t9_jidir: jidirGrid, t9_qardeela: qardeelaGrid, t9_janta: jantaGrid },
  headers: { t9_humra: HumraHeader, t9_khusla: KhuslaHeader, t9_jidir: JidirHeader, t9_qardeela: QardeelaHeader, t9_janta: JantaHeader },
  footers: { t9_humra: HumraFooter, t9_khusla: KhuslaFooter, t9_jidir: JidirFooter, t9_qardeela: QardeelaFooter, t9_janta: JantaFooter },
};
