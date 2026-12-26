"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";
import { SentToPhoneProvider } from "@/hooks/use-mobile";
import { PHONE_SEGMENT } from "@/lib/phone-route";

/** Tells everything in the root layout whether the server drew this page for a phone (lib/phone-route.ts). */
export function PhoneRoute({ children }: { children: ReactNode }) {
    return <SentToPhoneProvider value={useSelectedLayoutSegment() === PHONE_SEGMENT}>{children}</SentToPhoneProvider>;
}
