"use client";

import dynamic from "next/dynamic";

export const FabricSheerClient = dynamic(() => import("./fabric_sheer.client").then((m) => m.FabricSheerClient));
