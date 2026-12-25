"use client";

import dynamic from "next/dynamic";

export const Wrist = dynamic(() => import("./wrist.client").then((m) => m.Wrist));
