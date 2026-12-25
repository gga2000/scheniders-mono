"use client";

import dynamic from "next/dynamic";

export const BouquetStageClient = dynamic(() => import("./bouquet-stage.client").then((m) => m.BouquetStageClient));
