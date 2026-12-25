"use client";

import dynamic from "next/dynamic";

export const HowLongClient = dynamic(() => import("./how_long.client").then((m) => m.HowLongClient));
