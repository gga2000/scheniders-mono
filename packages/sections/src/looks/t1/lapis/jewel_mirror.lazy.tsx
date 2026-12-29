"use client";

// The mirror's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const JewelMirrorClient = dynamic(() => import("./jewel_mirror.client").then((m) => m.JewelMirrorClient));
