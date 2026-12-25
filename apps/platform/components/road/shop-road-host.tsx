"use client";

import { LazyPart } from "@/components/layout/lazy-part";

const loadShopRoad = () => import("./shop-road-slot").then((m) => m.ShopRoadSlot);
const NO_PROPS = {};

/** The shop's stage beside the greeting. Home does not wait for it: it has a read of its own to do first, and its code comes with that. */
export function ShopRoadHost() {
    return <LazyPart load={loadShopRoad} when props={NO_PROPS} silent />;
}
