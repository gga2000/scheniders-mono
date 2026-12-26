"use client";

// The shared basket's browser code, loaded only on the phones that are in one.

import dynamic from "next/dynamic";

export const GroupWatchRender = dynamic(() => import("./watch.client").then((m) => m.GroupWatchRender));
