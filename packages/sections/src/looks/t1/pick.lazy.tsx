"use client";

import dynamic from "next/dynamic";

export const QuickAdd = dynamic(() => import("./pick.client").then((m) => m.QuickAdd));
