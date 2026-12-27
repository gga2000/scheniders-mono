"use client";

import dynamic from "next/dynamic";

export const NafnufHeader = dynamic(() => import("./chrome.client").then((m) => m.NafnufHeader));
export const NafnufFooter = dynamic(() => import("./chrome.client").then((m) => m.NafnufFooter));
