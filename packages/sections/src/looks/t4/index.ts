import type { LookPack } from "../types";
import { DaftarCard } from "./daftar/card";
import { DaftarCategoryHead } from "./daftar/category-head";
import { DaftarFooter } from "./daftar/footer.lazy";
import { DaftarHeader } from "./daftar/header.lazy";
import { DarCard } from "./dar/card";
import { DarFooter } from "./dar/footer.lazy";
import { DarHeader } from "./dar/header.lazy";
import { SellaCard } from "./sella/card";
import { SellaCategoryHead } from "./sella/category-head";
import { SellaFooter } from "./sella/footer.lazy";
import { SellaHeader } from "./sella/header.lazy";
import { lookGridOf } from "./shell/look-grid";
import { SiniyaCard } from "./siniya/card";
import { SiniyaFooter } from "./siniya/footer.lazy";
import { SiniyaHeader } from "./siniya/header.lazy";
import { WardaCard } from "./warda/card";
import { WardaFooter } from "./warda/footer.lazy";
import { WardaHeader } from "./warda/header.lazy";

export const t4Looks: LookPack = {
  grids: {
    t4_dar: lookGridOf("t4d", DarCard),
    t4_siniya: lookGridOf("t4s", SiniyaCard, "mx-auto max-w-6xl"),
    t4_sella: { ...lookGridOf("t4m", SellaCard, "mx-auto max-w-[84rem]"), CategoryHead: SellaCategoryHead },
    t4_warda: lookGridOf("t4w", WardaCard, "mx-auto max-w-[76rem]"),
    t4_daftar: { ...lookGridOf("t4n", DaftarCard, "mx-auto max-w-[80rem]"), CategoryHead: DaftarCategoryHead },
  },
  headers: { t4_dar: DarHeader, t4_siniya: SiniyaHeader, t4_sella: SellaHeader, t4_warda: WardaHeader, t4_daftar: DaftarHeader },
  headerOverHero: { t4_dar: "room_walk", t4_sella: ["basket_list", "market_aisles"] },
  footers: { t4_dar: DarFooter, t4_siniya: SiniyaFooter, t4_sella: SellaFooter, t4_warda: WardaFooter, t4_daftar: DaftarFooter },
};
