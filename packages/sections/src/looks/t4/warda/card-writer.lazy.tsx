"use client";

import dynamic from "next/dynamic";

export const CardWriterClient = dynamic(() => import("./card-writer.client").then((m) => m.CardWriterClient));
