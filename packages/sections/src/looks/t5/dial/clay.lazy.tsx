"use client";

import dynamic from "next/dynamic";

export const ClayClock = dynamic(() => import("./clay.client").then((m) => m.ClayClock));
