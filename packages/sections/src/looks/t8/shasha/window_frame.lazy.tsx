"use client";

import dynamic from "next/dynamic";

export const WindowFrame = dynamic(() => import("./window_frame.client").then((m) => m.WindowFrame));
