"use client";

import dynamic from "next/dynamic";

export const SiniyaFooter = dynamic(() => import("./footer.client").then((m) => m.SiniyaFooter));
