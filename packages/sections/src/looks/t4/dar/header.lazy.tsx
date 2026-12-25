"use client";

import dynamic from "next/dynamic";

export const DarHeader = dynamic(() => import("./header.client").then((m) => m.DarHeader));
