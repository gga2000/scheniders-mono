"use client";

import dynamic from "next/dynamic";

export const PenTestClient = dynamic(() => import("./pen-test.client").then((m) => m.PenTestClient));
