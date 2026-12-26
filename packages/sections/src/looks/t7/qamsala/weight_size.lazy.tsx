"use client";

import dynamic from "next/dynamic";

export const WeightSizeClient = dynamic(() => import("./weight_size.client").then((m) => m.WeightSizeClient));
