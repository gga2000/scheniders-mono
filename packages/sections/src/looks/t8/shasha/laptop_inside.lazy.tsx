"use client";

import dynamic from "next/dynamic";

export const LaptopInsideClient = dynamic(() => import("./laptop_inside.client").then((m) => m.LaptopInsideClient));
