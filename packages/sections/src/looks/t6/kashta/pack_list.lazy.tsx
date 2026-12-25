"use client";

import dynamic from "next/dynamic";

export const PackListClient = dynamic(() => import("./pack_list.client").then((m) => m.PackListClient));
