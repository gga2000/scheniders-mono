"use client";

import dynamic from "next/dynamic";

export const PressDropClient = dynamic(() => import("./press_drop.client").then((m) => m.PressDropClient));
