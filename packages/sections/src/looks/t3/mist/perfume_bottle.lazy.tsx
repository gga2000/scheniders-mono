"use client";

import dynamic from "next/dynamic";

export const PerfumeBottleClient = dynamic(() => import("./perfume_bottle.client").then((m) => m.PerfumeBottleClient));
