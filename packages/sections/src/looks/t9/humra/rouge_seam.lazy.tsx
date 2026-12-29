"use client";

import dynamic from "next/dynamic";

export const RougeSeamClient = dynamic(() => import("./rouge_seam.client").then((m) => m.RougeSeamClient));
