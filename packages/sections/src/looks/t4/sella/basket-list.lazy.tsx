"use client";

import dynamic from "next/dynamic";

export const BasketListClient = dynamic(() => import("./basket-list.client").then((m) => m.BasketListClient));
