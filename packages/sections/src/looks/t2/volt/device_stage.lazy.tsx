"use client";

// device_stage's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const DeviceStageClient = dynamic(() => import("./device_stage.client").then((m) => m.DeviceStageClient));
