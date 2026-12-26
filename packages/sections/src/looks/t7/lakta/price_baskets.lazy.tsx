"use client";

import dynamic from "next/dynamic";

export const PriceBasketsClient = dynamic(() => import("./price_baskets.client").then((m) => m.PriceBasketsClient));
