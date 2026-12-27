"use client";

import dynamic from "next/dynamic";

export const HairPartClient = dynamic(() => import("./hair_part.client").then((m) => m.HairPartClient));
