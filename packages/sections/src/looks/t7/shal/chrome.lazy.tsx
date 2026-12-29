"use client";

import dynamic from "next/dynamic";

export const ShalHeader = dynamic(() => import("./chrome.client").then((m) => m.ShalHeader));
export const ShalFooter = dynamic(() => import("./chrome.client").then((m) => m.ShalFooter));
