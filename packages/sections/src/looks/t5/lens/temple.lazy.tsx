"use client";

import dynamic from "next/dynamic";

export const Temple = dynamic(() => import("./temple.client").then((m) => m.Temple));
