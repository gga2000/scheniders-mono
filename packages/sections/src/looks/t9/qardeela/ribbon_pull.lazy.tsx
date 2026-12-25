"use client";

import dynamic from "next/dynamic";

export const RibbonPullClient = dynamic(() => import("./ribbon_pull.client").then((m) => m.RibbonPullClient));
