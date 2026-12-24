"use client";

import dynamic from "next/dynamic";

export const ShelfHeader = dynamic(() => import("./chrome.client").then((m) => m.ShelfHeader));
export const ShelfFooter = dynamic(() => import("./chrome.client").then((m) => m.ShelfFooter));
