"use client";

import dynamic from "next/dynamic";

export const SellaFooter = dynamic(() => import("./footer.client").then((m) => m.SellaFooter));
