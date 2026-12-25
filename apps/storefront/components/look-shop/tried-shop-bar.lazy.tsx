"use client";

// The line over a merchant's own shop in a look they are trying on. No
// shopper's page shows it, so no shopper downloads it: the store layout
// reaches this file on every page.
import dynamic from "next/dynamic";

export const TriedShopBar = dynamic(() => import("./tried-shop-bar").then((m) => m.TriedShopBar));
