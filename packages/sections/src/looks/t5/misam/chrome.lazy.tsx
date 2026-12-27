"use client";

import dynamic from "next/dynamic";

export const MisamHeader = dynamic(() => import("./chrome.client").then((m) => m.MisamHeader));
export const MisamFooter = dynamic(() => import("./chrome.client").then((m) => m.MisamFooter));
