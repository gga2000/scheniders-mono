"use client";

import dynamic from "next/dynamic";

export const LightSpotsClient = dynamic(() => import("./light_spots.client").then((m) => m.LightSpotsClient));
