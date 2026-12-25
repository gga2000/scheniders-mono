"use client";

import dynamic from "next/dynamic";

export const Watch = dynamic(() => import("./watch.client").then((m) => m.Watch));
