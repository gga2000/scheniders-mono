"use client";

// The look's header, loaded only in a store that wears it.
import dynamic from "next/dynamic";

export const OutfitHeader = dynamic(() => import("./header.client").then((m) => m.OutfitHeader));
