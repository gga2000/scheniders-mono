import type { LookPack } from "../types";
import { humraGrid } from "./humra/card";
import { HumraFooter, HumraHeader } from "./humra/chrome.lazy";
import { khuslaGrid } from "./khusla/card";
import { KhuslaFooter, KhuslaHeader } from "./khusla/chrome.lazy";

export const t9Looks: LookPack = {
  grids: { t9_humra: humraGrid, t9_khusla: khuslaGrid },
  headers: { t9_humra: HumraHeader, t9_khusla: KhuslaHeader },
  footers: { t9_humra: HumraFooter, t9_khusla: KhuslaFooter },
};
