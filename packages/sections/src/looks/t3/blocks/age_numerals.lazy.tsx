"use client";

import dynamic from "next/dynamic";

export const AgeNumeralsClient = dynamic(() => import("./age_numerals.client").then((m) => m.AgeNumeralsClient));
