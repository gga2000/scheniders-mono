"use client";

import dynamic from "next/dynamic";

export const GiftBudgetClient = dynamic(() => import("./gift-budget.client").then((m) => m.GiftBudgetClient));
