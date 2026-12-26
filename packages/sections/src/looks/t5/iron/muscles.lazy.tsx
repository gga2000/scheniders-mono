"use client";

import dynamic from "next/dynamic";

export const Muscles = dynamic(() => import("./muscles.client").then((m) => m.Muscles));
