"use client";

import dynamic from "next/dynamic";

export const FeedNoteClient = dynamic(() => import("./feed_note.client").then((m) => m.FeedNoteClient));
