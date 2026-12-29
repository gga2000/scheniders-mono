"use client";

import { useState } from "react";

/** The pages of a shop there is a button for. */
export type ShopPlace = "home" | "product" | "order";

/** Where each page is in one shop; null where that shop has no such page. */
export type ShopPlaces = Record<ShopPlace, string | null>;

function placeOf(path: string): ShopPlace | null {
    if (path === "/") return "home";
    if (path.startsWith("/products/")) return "product";
    return /^\/(?:cart|checkout)(?:\/|$)/.test(path) ? "order" : null;
}

interface Step {
    shop: string;
    place: ShopPlace | null;
    path: string;
    count: number;
}

export interface ShopWalk {
    /** The page the merchant is on. */
    path: string;
    /** The button of that page, or null anywhere else in the shop. */
    place: ShopPlace | null;
    /** Goes up each time a button opens a page. */
    count: number;
    go: (place: ShopPlace) => void;
    /** The shop says which page it shows: someone is walking around in it. */
    at: (path: string) => void;
}

/**
 * Where a merchant is in the shop on the stage. Another shop (another look,
 * or their own) opens on the same kind of page: from one look's product they
 * step to the next one's.
 */
export function useShopWalk(shop: string, places: ShopPlaces): ShopWalk {
    const [step, setStep] = useState<Step>({ shop, place: "home", path: "/", count: 0 });
    const here = step.shop === shop;
    // A shop with no such page opens on its front page.
    const place = here ? step.place : step.place && places[step.place] ? step.place : "home";
    const path = here ? step.path : ((place && places[place]) ?? "/");
    const { count } = step;
    return {
        path,
        place,
        count,
        go: (to) => setStep({ shop, place: to, path: places[to] ?? "/", count: count + 1 }),
        at: (shown) => setStep((was) => ({ shop, place: placeOf(shown), path: shown, count: was.count })),
    };
}
