"use client";

// desk_row's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const DeskRowClient = dynamic(() => import("./desk_row.client").then((m) => m.DeskRowClient));
