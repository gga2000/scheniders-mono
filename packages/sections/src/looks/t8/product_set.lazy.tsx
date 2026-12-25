"use client";

import dynamic from "next/dynamic";

export const CaseFrame = dynamic(() => import("./takka/case_frame").then((m) => m.CaseFrame));
