"use client";

import dynamic from "next/dynamic";

export const MistHeader = dynamic(() => import("./chrome.client").then((m) => m.MistHeader));
export const MistFooter = dynamic(() => import("./chrome.client").then((m) => m.MistFooter));
