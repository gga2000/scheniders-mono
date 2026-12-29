"use client";

// The browser code of the car in the opening, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const Road = dynamic(() => import("./road.client").then((m) => m.Road));
