"use client";

import dynamic from "next/dynamic";

export const WorldPagesClient = dynamic(() => import("./world-pages.client").then((m) => m.WorldPagesClient));
