"use client";

import dynamic from "next/dynamic";

export const StoveKnobClient = dynamic(() => import("./stove_knob.client").then((m) => m.StoveKnobClient));
