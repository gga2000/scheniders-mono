"use client";

import dynamic from "next/dynamic";

export const TorchNotesClient = dynamic(() => import("./torch_notes.client").then((m) => m.TorchNotesClient));
