"use client";

// The magnifying glass's browser code, loaded only on a page that has one.
import dynamic from "next/dynamic";

export const Glass = dynamic(() => import("./glass.client").then((m) => m.Glass));
