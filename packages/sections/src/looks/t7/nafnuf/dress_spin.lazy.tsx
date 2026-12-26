"use client";

import dynamic from "next/dynamic";

export const DressSpinClient = dynamic(() => import("./dress_spin.client").then((m) => m.DressSpinClient));
