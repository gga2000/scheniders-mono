"use client";

import dynamic from "next/dynamic";

export const PileDigClient = dynamic(() => import("./pile_dig.client").then((m) => m.PileDigClient));
