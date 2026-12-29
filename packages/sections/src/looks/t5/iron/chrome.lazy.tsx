"use client";

import dynamic from "next/dynamic";

export const IronHeader = dynamic(() => import("./chrome.client").then((m) => m.IronHeader));
export const IronFooter = dynamic(() => import("./chrome.client").then((m) => m.IronFooter));
