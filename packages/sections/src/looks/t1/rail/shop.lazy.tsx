"use client";

// The look's header and footer, loaded only in a store that wears it.
import dynamic from "next/dynamic";

export const RailHeader = dynamic(() => import("./shop.client").then((m) => m.RailHeader));
export const RailFooter = dynamic(() => import("./shop.client").then((m) => m.RailFooter));
