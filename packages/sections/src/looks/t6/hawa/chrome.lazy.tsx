"use client";

import dynamic from "next/dynamic";

export const HawaHeader = dynamic(() => import("./chrome.client").then((m) => m.HawaHeader));
export const HawaFooter = dynamic(() => import("./chrome.client").then((m) => m.HawaFooter));
