"use client";

// The browser code of enamel_hero's kitchen, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const Kitchen = dynamic(() => import("./kitchen.client").then((m) => m.Kitchen));
