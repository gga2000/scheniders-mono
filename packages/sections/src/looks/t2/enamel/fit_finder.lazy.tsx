"use client";

// fit_finder's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const FitFinderClient = dynamic(() => import("./fit_finder.client").then((m) => m.FitFinderClient));
