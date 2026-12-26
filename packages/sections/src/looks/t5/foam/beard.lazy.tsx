"use client";

import dynamic from "next/dynamic";

export const Beard = dynamic(() => import("./beard.client").then((m) => m.Beard));
