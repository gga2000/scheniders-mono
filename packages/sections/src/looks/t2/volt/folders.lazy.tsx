"use client";

// bento_links' browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const Folders = dynamic(() => import("./folders.client").then((m) => m.Folders));
