"use client";

import dynamic from "next/dynamic";

export const CaseFrame = dynamic(() => import("./case_frame.client").then((m) => m.CaseFrame));
