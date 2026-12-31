import { lookSections } from "../types";
import buyerWords from "./buyer_words";
import deliveryRoad from "./delivery_road";
import scentJourney from "./scent_journey";
import scentShelf from "./scent_shelf";
import scentShow from "./scent_show";
import scentWall from "./scent_wall";

export const t10Sections = lookSections(scentShow, scentShelf, scentWall, scentJourney, deliveryRoad, buyerWords);
