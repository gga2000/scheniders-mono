"use client";

import dynamic from "next/dynamic";

export const HumraHeader = dynamic(() => import("./chrome.client").then((m) => m.HumraHeader));
export const HumraFooter = dynamic(() => import("./chrome.client").then((m) => m.HumraFooter));
