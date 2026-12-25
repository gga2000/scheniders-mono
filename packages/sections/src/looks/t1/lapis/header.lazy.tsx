"use client";

import dynamic from "next/dynamic";

export const LapisHeader = dynamic(() => import("./header.client").then((m) => m.LapisHeader));
