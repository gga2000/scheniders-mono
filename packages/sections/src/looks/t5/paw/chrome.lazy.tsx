"use client";

import dynamic from "next/dynamic";

export const PawHeader = dynamic(() => import("./chrome.client").then((m) => m.PawHeader));
export const PawFooter = dynamic(() => import("./chrome.client").then((m) => m.PawFooter));
