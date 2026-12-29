"use client";

import dynamic from "next/dynamic";

export const LengthGuideClient = dynamic(() => import("./length_guide.client").then((m) => m.LengthGuideClient));
