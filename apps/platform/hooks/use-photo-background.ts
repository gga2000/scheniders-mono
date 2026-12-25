"use client";

import { useState } from "react";
import { z } from "zod";
import { PHOTO_BACKGROUNDS, type PhotoBackground } from "@/lib/product-photos/edits";

const KEY = "fermi-photo-background";
const chosenBefore = z.enum(PHOTO_BACKGROUNDS).catch(PHOTO_BACKGROUNDS[0]);

/** The background for professional photos. The phone remembers the last one, so a shop's photos come out alike without choosing each time. */
export function usePhotoBackground(): [PhotoBackground, (next: PhotoBackground) => void] {
    const [background, setBackground] = useState<PhotoBackground>(() => {
        try {
            return chosenBefore.parse(window.localStorage.getItem(KEY));
        } catch {
            // Storage switched off, or drawn on the server: the first one.
            return PHOTO_BACKGROUNDS[0];
        }
    });
    const choose = (next: PhotoBackground) => {
        setBackground(next);
        try {
            window.localStorage.setItem(KEY, next);
        } catch {
            // Storage switched off: chosen for this visit only.
        }
    };
    return [background, choose];
}
