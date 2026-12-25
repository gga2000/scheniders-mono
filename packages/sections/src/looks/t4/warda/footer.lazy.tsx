"use client";

import dynamic from "next/dynamic";

export const WardaFooter = dynamic(() => import("./footer.client").then((m) => m.WardaFooter));
