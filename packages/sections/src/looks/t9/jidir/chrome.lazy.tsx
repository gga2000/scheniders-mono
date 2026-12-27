"use client";

import dynamic from "next/dynamic";

export const JidirHeader = dynamic(() => import("./chrome.client").then((m) => m.JidirHeader));
export const JidirFooter = dynamic(() => import("./chrome.client").then((m) => m.JidirFooter));
