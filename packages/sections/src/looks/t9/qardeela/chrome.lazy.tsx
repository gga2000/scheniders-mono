"use client";

import dynamic from "next/dynamic";

export const QardeelaHeader = dynamic(() => import("./chrome.client").then((m) => m.QardeelaHeader));
export const QardeelaFooter = dynamic(() => import("./chrome.client").then((m) => m.QardeelaFooter));
