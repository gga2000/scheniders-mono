"use client";

import dynamic from "next/dynamic";

export const Pet = dynamic(() => import("./pet.client").then((m) => m.Pet));
