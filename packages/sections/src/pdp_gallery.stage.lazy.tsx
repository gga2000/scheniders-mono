"use client";

// pdp_gallery's "stage" look, loaded only on a product page that wears it: the
// other galleries must not carry its code. Tests import the .client module
// itself (vitest alias).
import dynamic from "next/dynamic";

export const GalleryStage = dynamic(() => import("./pdp_gallery.stage.client").then((m) => m.GalleryStage));
