"use client";

import dynamic from "next/dynamic";

export const CupCountClient = dynamic(() => import("./cup_count.client").then((m) => m.CupCountClient));
