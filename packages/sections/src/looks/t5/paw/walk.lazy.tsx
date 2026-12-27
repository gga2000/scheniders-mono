"use client";

import dynamic from "next/dynamic";

export const Walk = dynamic(() => import("./walk.client").then((m) => m.Walk));
