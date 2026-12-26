"use client";

import dynamic from "next/dynamic";

export const ZipOpenClient = dynamic(() => import("./zip_open.client").then((m) => m.ZipOpenClient));
