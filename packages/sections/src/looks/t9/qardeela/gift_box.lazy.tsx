"use client";

import dynamic from "next/dynamic";

export const GiftBoxClient = dynamic(() => import("./gift_box.client").then((m) => m.GiftBoxClient));
