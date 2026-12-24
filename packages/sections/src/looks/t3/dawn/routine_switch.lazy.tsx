"use client";

import dynamic from "next/dynamic";

export const RoutineSwitchClient = dynamic(() => import("./routine_switch.client").then((m) => m.RoutineSwitchClient));
