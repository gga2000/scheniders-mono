"use client";

import dynamic from "next/dynamic";

export const SlotFrame = dynamic(() => import("./slot_frame.client").then((m) => m.SlotFrame));
