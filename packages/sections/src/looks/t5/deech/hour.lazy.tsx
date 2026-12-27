"use client";

import dynamic from "next/dynamic";

export const Hour = dynamic(() => import("./hour.client").then((m) => m.Hour));
