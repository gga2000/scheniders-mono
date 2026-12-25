"use client";

import dynamic from "next/dynamic";

export const PhoneMatchClient = dynamic(() => import("./phone_match.client").then((m) => m.PhoneMatchClient));
