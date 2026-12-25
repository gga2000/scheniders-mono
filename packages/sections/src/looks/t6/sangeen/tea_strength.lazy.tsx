"use client";

import dynamic from "next/dynamic";

export const TeaStrengthClient = dynamic(() => import("./tea_strength.client").then((m) => m.TeaStrengthClient));
