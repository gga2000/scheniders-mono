"use client";

import dynamic from "next/dynamic";

export const BearOutfitsClient = dynamic(() => import("./bear_outfits.client").then((m) => m.BearOutfitsClient));
