"use client";

import dynamic from "next/dynamic";

export const WheelSizeClient = dynamic(() => import("./wheel_size.client").then((m) => m.WheelSizeClient));
