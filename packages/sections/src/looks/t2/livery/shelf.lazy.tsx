"use client";

// The shelf's part in the car's answer, loaded only on a page with this look's shelf.
import dynamic from "next/dynamic";

export const CarShelf = dynamic(() => import("./shelf.client").then((m) => m.CarShelf));
