"use client";

import dynamic from "next/dynamic";

export const Drop = dynamic(() => import("./drop.client").then((m) => m.Drop));
