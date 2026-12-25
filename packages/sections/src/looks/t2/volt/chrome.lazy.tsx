"use client";

// Volt's header and footer, downloaded only by a store that wears the look.
import dynamic from "next/dynamic";

export const VoltHeader = dynamic(() => import("./chrome.client").then((m) => m.VoltHeader));
export const VoltFooter = dynamic(() => import("./chrome.client").then((m) => m.VoltFooter));
