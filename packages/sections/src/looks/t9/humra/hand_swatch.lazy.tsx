"use client";

import dynamic from "next/dynamic";

export const HandSwatchClient = dynamic(() => import("./hand_swatch.client").then((m) => m.HandSwatchClient));
