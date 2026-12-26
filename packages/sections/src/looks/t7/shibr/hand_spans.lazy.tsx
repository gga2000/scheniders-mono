"use client";

import dynamic from "next/dynamic";

export const HandSpansClient = dynamic(() => import("./hand_spans.client").then((m) => m.HandSpansClient));
