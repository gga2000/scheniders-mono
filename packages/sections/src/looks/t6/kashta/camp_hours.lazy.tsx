"use client";

import dynamic from "next/dynamic";

export const CampHoursClient = dynamic(() => import("./camp_hours.client").then((m) => m.CampHoursClient));
