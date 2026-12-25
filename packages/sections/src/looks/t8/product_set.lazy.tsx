"use client";

import dynamic from "next/dynamic";

export const CaseFrame = dynamic(() => import("./takka/case_frame").then((m) => m.CaseFrame));
export const WindowFrame = dynamic(() => import("./shasha/window_frame").then((m) => m.WindowFrame));
