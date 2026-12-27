"use client";

import { Suspense, useState, type ReactNode } from "react";
import { useSentToPhone } from "@/hooks/use-mobile";

/**
 * Where one of the phone's two bars stands while its code arrives. In a page
 * the server drew for a phone the bar is on screen already and wakes up with
 * the page: a boundary of its own would take it away again when something above
 * it changes before it is awake. In any other page `meanwhile` keeps its place.
 */
export function PhoneBar({ meanwhile = null, children }: { meanwhile?: ReactNode; children: ReactNode }) {
    // For the document's whole life: a bar must not mount anew on the way to a page that was drawn for a computer.
    const [drawnByServer] = useState(useSentToPhone());
    return drawnByServer ? children : <Suspense fallback={meanwhile}>{children}</Suspense>;
}
