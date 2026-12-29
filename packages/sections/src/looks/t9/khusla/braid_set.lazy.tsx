"use client";

import dynamic from "next/dynamic";

export const BraidSetClient = dynamic(() => import("./braid_set.client").then((m) => m.BraidSetClient));
