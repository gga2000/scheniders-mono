"use client";

import dynamic from "next/dynamic";

export const HoldRideClient = dynamic(() => import("./hold_ride.client").then((m) => m.HoldRideClient));
