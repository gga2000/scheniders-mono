"use client";

// The product page's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const StagePhotos = dynamic(() => import("./piece_stage.client").then((m) => m.StagePhotos));
export const StagePanel = dynamic(() => import("./piece_stage.client").then((m) => m.StagePanel));
