"use client";

import dynamic from "next/dynamic";

export const SangeenHeader = dynamic(() => import("./chrome.client").then((m) => m.SangeenHeader));
export const SangeenFooter = dynamic(() => import("./chrome.client").then((m) => m.SangeenFooter));
