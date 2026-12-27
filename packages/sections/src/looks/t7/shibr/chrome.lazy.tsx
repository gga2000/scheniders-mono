"use client";

import dynamic from "next/dynamic";

export const ShibrHeader = dynamic(() => import("./chrome.client").then((m) => m.ShibrHeader));
export const ShibrFooter = dynamic(() => import("./chrome.client").then((m) => m.ShibrFooter));
