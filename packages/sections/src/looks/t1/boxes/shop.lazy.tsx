"use client";

// The look's header and footer, loaded only in a store that wears it.
import dynamic from "next/dynamic";

export const BoxesHeader = dynamic(() => import("./shop.client").then((m) => m.BoxesHeader));
export const BoxesFooter = dynamic(() => import("./shop.client").then((m) => m.BoxesFooter));
