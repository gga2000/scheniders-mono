"use client";

import dynamic from "next/dynamic";

export const LipstickWallClient = dynamic(() => import("./lipstick_wall.client").then((m) => m.LipstickWallClient));
