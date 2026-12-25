"use client";

// The tower's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const BoxStackClient = dynamic(() => import("./box_stack.client").then((m) => m.BoxStackClient));
