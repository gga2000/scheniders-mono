"use client";

import dynamic from "next/dynamic";

export const DarFooter = dynamic(() => import("./footer.client").then((m) => m.DarFooter));
