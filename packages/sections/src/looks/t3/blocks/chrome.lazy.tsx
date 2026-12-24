"use client";

import dynamic from "next/dynamic";

export const BlocksHeader = dynamic(() => import("./chrome.client").then((m) => m.BlocksHeader));
export const BlocksFooter = dynamic(() => import("./chrome.client").then((m) => m.BlocksFooter));
