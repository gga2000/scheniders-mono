"use client";

import dynamic from "next/dynamic";

export const CoverSpinClient = dynamic(() => import("./cover_spin.client").then((m) => m.CoverSpinClient));
