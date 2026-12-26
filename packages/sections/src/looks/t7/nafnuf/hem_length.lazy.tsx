"use client";

import dynamic from "next/dynamic";

export const HemLengthClient = dynamic(() => import("./hem_length.client").then((m) => m.HemLengthClient));
