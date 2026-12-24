"use client";

import dynamic from "next/dynamic";

export const StageGallery = dynamic(() => import("./product_stage.client").then((m) => m.StageGallery));
