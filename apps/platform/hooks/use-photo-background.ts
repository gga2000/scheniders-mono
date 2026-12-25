"use client";

import { useState } from "react";
import { z } from "zod";
import { PHOTO_BACKGROUNDS, type PhotoBackground } from "@/lib/product-photos/edits";
import type { ShopLook } from "@/lib/product-photos/shop-look";

const KEY = "fermi-photo-background";
const chosenBefore = z.enum(PHOTO_BACKGROUNDS).catch(PHOTO_BACKGROUNDS[0]);

/**
 * The background for professional photos, so that a shop's photos come out
 * alike without choosing each time: the one of the shop's own look, or until
 * it has one, the last one chosen on this phone.
 */
export function usePhotoBackground(shopLook: ShopLook | null | undefined): [PhotoBackground, (next: PhotoBackground) => void] {
    const [background, setBackground] = useState<PhotoBackground>(() => {
        if (shopLook) return shopLook.background;
        try {
            return chosenBefore.parse(window.localStorage.getItem(KEY));
        } catch {
            // Storage switched off, or drawn on the server: the first one.
            return PHOTO_BACKGROUNDS[0];
        }
    });
    const choose = (next: PhotoBackground) => {
        setBackground(next);
        // Another one for this once: the shop keeps its look.
        if (shopLook) return;
        try {
            window.localStorage.setItem(KEY, next);
        } catch {
            // Storage switched off: chosen for this visit only.
        }
    };
    return [background, choose];
}
