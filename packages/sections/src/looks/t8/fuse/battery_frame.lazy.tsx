"use client";

import dynamic from "next/dynamic";

export const BatteryFrame = dynamic(() => import("./battery_frame.client").then((m) => m.BatteryFrame));
