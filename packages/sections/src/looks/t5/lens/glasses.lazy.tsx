"use client";

import dynamic from "next/dynamic";

export const Glasses = dynamic(() => import("./glasses.client").then((m) => m.Glasses));
