"use client";

import dynamic from "next/dynamic";

export const Turn = dynamic(() => import("./turn.client").then((m) => m.Turn));
