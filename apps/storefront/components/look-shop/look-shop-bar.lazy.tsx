"use client";

// The preview shop's line, loaded only in a preview shop: the store layout
// reaches this file on every shop's page, so a static import here would put
// it in every shopper's first download.
import dynamic from "next/dynamic";

export const LookShopBar = dynamic(() => import("./look-shop-bar").then((m) => m.LookShopBar));
