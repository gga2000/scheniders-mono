"use client";

import dynamic from "next/dynamic";

export const Bar = dynamic(() => import("./bar.client").then((m) => m.Bar));
