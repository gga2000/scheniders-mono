"use client";

import dynamic from "next/dynamic";

export const Who = dynamic(() => import("./who.client").then((m) => m.Who));
