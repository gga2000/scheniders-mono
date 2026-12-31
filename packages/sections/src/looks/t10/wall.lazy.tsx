"use client";

import dynamic from "next/dynamic";

export const Wall = dynamic(() => import("./wall.client").then((m) => m.Wall));
