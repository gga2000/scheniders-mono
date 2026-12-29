"use client";

import { useLanguage } from "@/hooks/use-language";

/** On the way this browser last signed in. */
export function LastUsedBadge({ floating = false }: { floating?: boolean }) {
    const { t } = useLanguage();
    return (
        <span
            className={`rounded-full bg-[#E5243B] px-2 py-1 text-[10.5px] font-semibold leading-none text-white ${
                floating ? "absolute -top-2.5 right-3 shadow-[0_2px_6px_rgba(30,30,30,0.12)]" : ""
            }`}
        >
            {t("login.lastUsed")}
        </span>
    );
}
