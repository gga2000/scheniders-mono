"use client";

import dynamic from "next/dynamic";

export const LapisFooter = dynamic(() => import("./footer.client").then((m) => m.LapisFooter));
