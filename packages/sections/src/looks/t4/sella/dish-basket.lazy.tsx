"use client";

import dynamic from "next/dynamic";

export const DishBasketClient = dynamic(() => import("./dish-basket.client").then((m) => m.DishBasketClient));
