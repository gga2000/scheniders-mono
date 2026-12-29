"use client";

// The look's header and footer, loaded only in a store that wears it.
import dynamic from "next/dynamic";

export const LapisHeader = dynamic(() => import("./shop.client").then((m) => m.LapisHeader));
export const LapisFooter = dynamic(() => import("./shop.client").then((m) => m.LapisFooter));
