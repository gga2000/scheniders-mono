"use client";

// The look's header and footer, loaded only in a store that wears it.
import dynamic from "next/dynamic";

export const TrackHeader = dynamic(() => import("./shop.client").then((m) => m.TrackHeader));
export const TrackFooter = dynamic(() => import("./shop.client").then((m) => m.TrackFooter));
