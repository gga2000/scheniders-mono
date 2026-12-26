"use client";

import dynamic from "next/dynamic";

export const CharmRailClient = dynamic(() => import("./charm_rail.client").then((m) => m.CharmRailClient));
