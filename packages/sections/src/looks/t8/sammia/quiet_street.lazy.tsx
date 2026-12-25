"use client";

import dynamic from "next/dynamic";

export const QuietStreetClient = dynamic(() => import("./quiet_street.client").then((m) => m.QuietStreetClient));
