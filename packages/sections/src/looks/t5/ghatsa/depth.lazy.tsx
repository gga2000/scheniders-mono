"use client";

import dynamic from "next/dynamic";

export const Depth = dynamic(() => import("./depth.client").then((m) => m.Depth));
