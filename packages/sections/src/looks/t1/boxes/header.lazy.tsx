"use client";

import dynamic from "next/dynamic";

export const BoxesHeader = dynamic(() => import("./header.client").then((m) => m.BoxesHeader));
