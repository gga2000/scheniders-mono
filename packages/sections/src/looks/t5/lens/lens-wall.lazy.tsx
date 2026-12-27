"use client";

import dynamic from "next/dynamic";

export const LensWall = dynamic(() => import("./lens-wall.client").then((m) => m.LensWall));
