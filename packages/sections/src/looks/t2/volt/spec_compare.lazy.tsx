"use client";

// spec_compare's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const SpecCompareClient = dynamic(() => import("./spec_compare.client").then((m) => m.SpecCompareClient));
