"use client";

import dynamic from "next/dynamic";

export const YarnBandsClient = dynamic(() => import("./yarn_bands.client").then((m) => m.YarnBandsClient));
