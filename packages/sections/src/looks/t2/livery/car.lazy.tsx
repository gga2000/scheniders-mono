"use client";

// The car plate's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const CarHome = dynamic(() => import("./car.client").then((m) => m.CarHome));
export const CarCheck = dynamic(() => import("./car.client").then((m) => m.CarCheck));
