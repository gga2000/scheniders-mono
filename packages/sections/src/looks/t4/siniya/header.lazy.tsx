"use client";

import dynamic from "next/dynamic";

export const SiniyaHeader = dynamic(() => import("./header.client").then((m) => m.SiniyaHeader));
