"use client";

// The magnifying glass's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const JewelTrayClient = dynamic(() => import("./jewel_tray.client").then((m) => m.JewelTrayClient));
