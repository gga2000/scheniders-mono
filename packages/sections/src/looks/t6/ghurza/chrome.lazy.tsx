"use client";

import dynamic from "next/dynamic";

export const GhurzaHeader = dynamic(() => import("./chrome.client").then((m) => m.GhurzaHeader));
export const GhurzaFooter = dynamic(() => import("./chrome.client").then((m) => m.GhurzaFooter));
