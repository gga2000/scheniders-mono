"use client";

import dynamic from "next/dynamic";

export const GuestTableClient = dynamic(() => import("./guest-table.client").then((m) => m.GuestTableClient));
