"use client";

import dynamic from "next/dynamic";

export const StageTapeClient = dynamic(() => import("./stage_tape.client").then((m) => m.StageTapeClient));
