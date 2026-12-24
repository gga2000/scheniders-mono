"use client";

import dynamic from "next/dynamic";

export const SpineShelfClient = dynamic(() => import("./spine-shelf.client").then((m) => m.SpineShelfClient));
