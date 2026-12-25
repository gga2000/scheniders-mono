"use client";

import dynamic from "next/dynamic";

export const PowerBackClient = dynamic(() => import("./power_back.client").then((m) => m.PowerBackClient));
