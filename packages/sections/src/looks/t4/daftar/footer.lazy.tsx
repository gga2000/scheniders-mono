"use client";

import dynamic from "next/dynamic";

export const DaftarFooter = dynamic(() => import("./footer.client").then((m) => m.DaftarFooter));
