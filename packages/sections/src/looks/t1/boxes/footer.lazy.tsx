"use client";

import dynamic from "next/dynamic";

export const BoxesFooter = dynamic(() => import("./footer.client").then((m) => m.BoxesFooter));
