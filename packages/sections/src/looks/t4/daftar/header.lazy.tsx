"use client";

import dynamic from "next/dynamic";

export const DaftarHeader = dynamic(() => import("./header.client").then((m) => m.DaftarHeader));
