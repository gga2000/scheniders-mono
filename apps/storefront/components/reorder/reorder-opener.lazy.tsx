"use client";

// The card's browser code, loaded only by a phone that has an order to repeat:
// most pages of the store reach the card, so a static import would put it in
// every shopper's first download. Loading it apart also keeps the parts it
// shares with the sections out of the page's own code (scripts/page-files.mjs).
import dynamic from "next/dynamic";

export const ReorderOpener = dynamic(() => import("./reorder-opener.client").then((m) => m.ReorderOpener));
