"use client";

// The look's header and footer, loaded only in a store that wears it.
import dynamic from "next/dynamic";

export const OutfitHeader = dynamic(() => import("./shop.client").then((m) => m.OutfitHeader));
export const OutfitFooter = dynamic(() => import("./shop.client").then((m) => m.OutfitFooter));
