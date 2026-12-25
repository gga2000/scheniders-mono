"use client";

import dynamic from "next/dynamic";

export const SandanaHeader = dynamic(() => import("./chrome.client").then((m) => m.SandanaHeader));
export const SandanaFooter = dynamic(() => import("./chrome.client").then((m) => m.SandanaFooter));
