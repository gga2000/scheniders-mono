"use client";

// The car plate's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const CarPlate = dynamic(() => import("./car.client").then((m) => m.CarPlate));
