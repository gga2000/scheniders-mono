"use client";

import dynamic from "next/dynamic";

export const SilkTouchClient = dynamic(() => import("./silk_touch.client").then((m) => m.SilkTouchClient));
