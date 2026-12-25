"use client";

import dynamic from "next/dynamic";

export const DawnHeader = dynamic(() => import("./chrome.client").then((m) => m.DawnHeader));
export const DawnFooter = dynamic(() => import("./chrome.client").then((m) => m.DawnFooter));
