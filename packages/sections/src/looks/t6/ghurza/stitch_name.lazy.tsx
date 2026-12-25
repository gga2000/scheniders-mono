"use client";

import dynamic from "next/dynamic";

export const StitchNameClient = dynamic(() => import("./stitch_name.client").then((m) => m.StitchNameClient));
