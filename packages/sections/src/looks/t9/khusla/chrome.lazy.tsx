"use client";

import dynamic from "next/dynamic";

export const KhuslaHeader = dynamic(() => import("./chrome.client").then((m) => m.KhuslaHeader));
export const KhuslaFooter = dynamic(() => import("./chrome.client").then((m) => m.KhuslaFooter));
