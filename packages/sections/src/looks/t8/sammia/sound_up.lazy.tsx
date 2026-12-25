"use client";

import dynamic from "next/dynamic";

export const SoundUpClient = dynamic(() => import("./sound_up.client").then((m) => m.SoundUpClient));
