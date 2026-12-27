"use client";

import dynamic from "next/dynamic";

export const PotLidClient = dynamic(() => import("./pot_lid.client").then((m) => m.PotLidClient));
