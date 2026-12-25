"use client";

import dynamic from "next/dynamic";

export const WardaHeader = dynamic(() => import("./header.client").then((m) => m.WardaHeader));
