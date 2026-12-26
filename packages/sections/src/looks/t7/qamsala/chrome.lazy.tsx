"use client";

import dynamic from "next/dynamic";

export const QamsalaHeader = dynamic(() => import("./chrome.client").then((m) => m.QamsalaHeader));
export const QamsalaFooter = dynamic(() => import("./chrome.client").then((m) => m.QamsalaFooter));
