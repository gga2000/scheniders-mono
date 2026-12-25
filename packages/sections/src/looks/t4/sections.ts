import { lookSections } from "../types";
import bookWorld from "./daftar/book-world";
import deskSkyline from "./daftar/desk-skyline";
import giftBudget from "./daftar/gift-budget";
import worldPages from "./daftar/world-pages";
import planSteps from "./dar/plan-steps";
import roomFit from "./dar/room-fit";
import roomWalk from "./dar/room-walk";
import pieceStory from "./piece-story-section";
import basketList from "./sella/basket-list";
import dishBasket from "./sella/dish-basket";
import marketAisles from "./sella/market-aisles";
import doilySteps from "./siniya/doily-steps";
import dripBand from "./siniya/drip-band";
import guestTable from "./siniya/guest-table";
import trayHero from "./siniya/tray-hero";
import bouquetStage from "./warda/bouquet-stage";
import cardWriter from "./warda/card-writer";
import ribbonSteps from "./warda/ribbon-steps";

export const t4Sections = lookSections(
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
  pieceStory,
  roomFit,
  guestTable,
  doilySteps,
  dishBasket,
  cardWriter,
);
