"use client";

import dynamic from "next/dynamic";

export const DialHeader = dynamic(() => import("./chrome.client").then((m) => m.DialHeader));
export const DialFooter = dynamic(() => import("./chrome.client").then((m) => m.DialFooter));
