"use client";

import dynamic from "next/dynamic";

export const BatteryFrame = dynamic(() => import("./fuse/battery_frame").then((m) => m.BatteryFrame));
export const CaseFrame = dynamic(() => import("./takka/case_frame").then((m) => m.CaseFrame));
export const PlayerFrame = dynamic(() => import("./sammia/player_frame").then((m) => m.PlayerFrame));
export const SlotFrame = dynamic(() => import("./dugma/slot_frame").then((m) => m.SlotFrame));
export const WindowFrame = dynamic(() => import("./shasha/window_frame").then((m) => m.WindowFrame));
