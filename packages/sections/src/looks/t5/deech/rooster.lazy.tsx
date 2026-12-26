"use client";

import dynamic from "next/dynamic";

export const Rooster = dynamic(() => import("./rooster.client").then((m) => m.Rooster));
