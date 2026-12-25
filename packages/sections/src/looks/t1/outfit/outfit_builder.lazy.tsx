"use client";

// The builder's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const OutfitBuilderClient = dynamic(() => import("./outfit_builder.client").then((m) => m.OutfitBuilderClient));
