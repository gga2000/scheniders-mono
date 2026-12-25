"use client";

import dynamic from "next/dynamic";

export const SammiaHeader = dynamic(() => import("./chrome.client").then((m) => m.SammiaHeader));
export const SammiaFooter = dynamic(() => import("./chrome.client").then((m) => m.SammiaFooter));
