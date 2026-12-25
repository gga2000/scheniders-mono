"use client";

import { useCallback } from "react";
import { useLanguage } from "@/hooks/use-language";

/** A stored day («2026-12-24») as people write it: «24 كانون الأول», "24 Dec". Read as UTC, so it never shifts. */
export function useLedgerDate(): (day: string) => string {
    const { language } = useLanguage();
    return useCallback(
        (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString(language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", {
            day: "numeric",
            month: language === "ar" ? "long" : "short",
            timeZone: "UTC",
        }),
        [language],
    );
}
