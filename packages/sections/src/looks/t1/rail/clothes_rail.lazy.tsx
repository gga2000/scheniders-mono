"use client";

// The rail's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const ClothesRailClient = dynamic(() => import("./clothes_rail.client").then((m) => m.ClothesRailClient));
