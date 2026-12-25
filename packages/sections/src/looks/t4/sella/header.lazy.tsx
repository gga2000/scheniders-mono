"use client";

import dynamic from "next/dynamic";

export const SellaHeader = dynamic(() => import("./header.client").then((m) => m.SellaHeader));
