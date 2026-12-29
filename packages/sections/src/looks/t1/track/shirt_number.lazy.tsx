"use client";

// The player's code comes with the pages that show him.

import dynamic from "next/dynamic";

export const ShirtNumberClient = dynamic(() => import("./shirt_number.client").then((m) => m.ShirtNumberClient));
