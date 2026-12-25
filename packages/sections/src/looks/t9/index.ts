import type { LookPack } from "../types";
import { humraGrid } from "./humra/card";
import { HumraFooter, HumraHeader } from "./humra/chrome.lazy";

export const t9Looks: LookPack = {
  grids: { t9_humra: humraGrid },
  headers: { t9_humra: HumraHeader },
  footers: { t9_humra: HumraFooter },
};
