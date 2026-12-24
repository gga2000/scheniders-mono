"use client";

import dynamic from "next/dynamic";

export const LetterBlocksClient = dynamic(() => import("./letter_blocks.client").then((m) => m.LetterBlocksClient));
