"use client";

import dynamic from "next/dynamic";

export const LaptopOpenClient = dynamic(() => import("./laptop_open.client").then((m) => m.LaptopOpenClient));
