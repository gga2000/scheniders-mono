"use client";

import { useEffect } from "react";
import { trackSignupVisit } from "@/lib/fermi-pixel";
import { countSignupStep } from "@/lib/fermi-visit";
import { reportError } from "@/lib/report-error";

/**
 * Sends Fermi's Meta Pixel PageView for the sign-up page, and the landing
 * hand-over Lead, as image requests (lib/fermi-pixel.ts). Meta's script is
 * never loaded here: this is where the password is typed (audit A-04).
 * The same opening is counted for the usefermi.com visit (lib/fermi-visit.ts).
 */
export function FermiSignupPixel() {
    useEffect(() => {
        countSignupStep({ event: "$pageview" });
        trackSignupVisit().catch((error: unknown) => reportError(error, { tags: { feature: "fermi-pixel" } }));
    }, []);
    return null;
}
