"use client";

// setup_builder's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const SetupBuilderClient = dynamic(() => import("./setup_builder.client").then((m) => m.SetupBuilderClient));
