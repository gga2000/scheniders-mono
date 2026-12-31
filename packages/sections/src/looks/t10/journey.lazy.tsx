"use client";

import dynamic from "next/dynamic";

export const RihlaMotion = dynamic(() => import("./journey.client").then((m) => m.RihlaMotion));
