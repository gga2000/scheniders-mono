"use client";

import dynamic from "next/dynamic";

export const PlayerFrame = dynamic(() => import("./player_frame.client").then((m) => m.PlayerFrame));
