"use client";

import dynamic from "next/dynamic";

export const GalleryHeader = dynamic(() => import("./chrome.client").then((m) => m.GalleryHeader));
export const GalleryFooter = dynamic(() => import("./chrome.client").then((m) => m.GalleryFooter));
