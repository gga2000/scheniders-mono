"use client";

import dynamic from "next/dynamic";

export const WaterGrowClient = dynamic(() => import("./water_grow.client").then((m) => m.WaterGrowClient));
