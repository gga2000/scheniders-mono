"use client";

import dynamic from "next/dynamic";

export const Shave = dynamic(() => import("./shave.client").then((m) => m.Shave));
