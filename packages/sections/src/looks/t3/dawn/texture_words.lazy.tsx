"use client";

import dynamic from "next/dynamic";

export const TextureWordsClient = dynamic(() => import("./texture_words.client").then((m) => m.TextureWordsClient));
