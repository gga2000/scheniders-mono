"use client";

import dynamic from "next/dynamic";

export const BlisterCard = dynamic(() => import("./blister_pack.client").then((m) => m.BlisterCard));
export const BigSearch = dynamic(() => import("./blister_pack.client").then((m) => m.BigSearch));
