import { lookSections, type LookPack } from "../types";
import bookWorld from "./daftar/book-world";
import { DaftarCard } from "./daftar/card";
import { DaftarCategoryHead } from "./daftar/category-head";
import deskSkyline from "./daftar/desk-skyline";
import { DaftarFooter } from "./daftar/footer.lazy";
import giftBudget from "./daftar/gift-budget";
import { DaftarHeader } from "./daftar/header.lazy";
import worldPages from "./daftar/world-pages";
import { DarCard } from "./dar/card";
import { DarFooter } from "./dar/footer.lazy";
import { DarHeader } from "./dar/header.lazy";
import planSteps from "./dar/plan-steps";
import roomFit from "./dar/room-fit";
import roomWalk from "./dar/room-walk";
import productStory from "./product-story-section";
import basketList from "./sella/basket-list";
import { SellaCard } from "./sella/card";
import { SellaCategoryHead } from "./sella/category-head";
import dishBasket from "./sella/dish-basket";
import { SellaFooter } from "./sella/footer.lazy";
import { SellaHeader } from "./sella/header.lazy";
import marketAisles from "./sella/market-aisles";
import { lookGridOf } from "./shell/look-grid";
import { SiniyaCard } from "./siniya/card";
import doilySteps from "./siniya/doily-steps";
import dripBand from "./siniya/drip-band";
import { SiniyaFooter } from "./siniya/footer.lazy";
import guestTable from "./siniya/guest-table";
import { SiniyaHeader } from "./siniya/header.lazy";
import trayHero from "./siniya/tray-hero";
import bouquetStage from "./warda/bouquet-stage";
import { WardaCard } from "./warda/card";
import cardWriter from "./warda/card-writer";
import { WardaFooter } from "./warda/footer.lazy";
import { WardaHeader } from "./warda/header.lazy";
import ribbonSteps from "./warda/ribbon-steps";

export const t4Looks: LookPack = {
  sections: lookSections(
    roomWalk,
    planSteps,
    trayHero,
    dripBand,
    basketList,
    marketAisles,
    bouquetStage,
    ribbonSteps,
    bookWorld,
    worldPages,
    giftBudget,
    deskSkyline,
    productStory,
    roomFit,
    guestTable,
    doilySteps,
    dishBasket,
    cardWriter,
  ),
  grids: {
    t4_dar: lookGridOf("t4d", DarCard),
    t4_siniya: lookGridOf("t4s", SiniyaCard, "mx-auto max-w-6xl"),
    t4_sella: { ...lookGridOf("t4m", SellaCard, "mx-auto max-w-[84rem]"), CategoryHead: SellaCategoryHead },
    t4_warda: lookGridOf("t4w", WardaCard, "mx-auto max-w-[76rem]"),
    t4_daftar: { ...lookGridOf("t4n", DaftarCard, "mx-auto max-w-[80rem]"), CategoryHead: DaftarCategoryHead },
  },
  headers: { t4_dar: DarHeader, t4_siniya: SiniyaHeader, t4_sella: SellaHeader, t4_warda: WardaHeader, t4_daftar: DaftarHeader },
  footers: { t4_dar: DarFooter, t4_siniya: SiniyaFooter, t4_sella: SellaFooter, t4_warda: WardaFooter, t4_daftar: DaftarFooter },
};
