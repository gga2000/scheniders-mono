"use client";

import dynamic from "next/dynamic";

export const FuseHeader = dynamic(() => import("./chrome.client").then((m) => m.FuseHeader));
export const FuseFooter = dynamic(() => import("./chrome.client").then((m) => m.FuseFooter));
