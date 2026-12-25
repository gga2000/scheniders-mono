"use client";

// The look's footer, loaded only in a store that wears it.
import dynamic from "next/dynamic";

export const OutfitFooter = dynamic(() => import("./footer.client").then((m) => m.OutfitFooter));
