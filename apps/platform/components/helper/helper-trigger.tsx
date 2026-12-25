"use client";

import { FermiMark } from "@/components/layout/fermi-logo";
import { HEADER_ACTION_CLASS } from "@/components/layout/header-action-button";
import { useLanguage } from "@/components/providers/language-provider";
import { useHelperStatus } from "@/hooks/use-helper";
import { useHelperStore } from "@/store/use-helper-store";

/** Opens Bimo, Fermi's helper. Renders nothing in a shop that does not have it. */
export function HelperTrigger() {
    const open = useHelperStore((s) => s.open);
    const { data } = useHelperStatus();
    const { t } = useLanguage();
    if (!data?.on) return null;
    return (
        <button type="button" onClick={open} title={t("helper.open")} aria-label={t("helper.open")} className={HEADER_ACTION_CLASS}>
            <HelperBadge className="h-7 w-7" />
        </button>
    );
}

/** Fermi's mark on its dark disc, so the neon reads on light and dark alike. */
export function HelperBadge({ className }: { className: string }) {
    return (
        <span className={`flex shrink-0 items-center justify-center rounded-full bg-[#1E1E1E] ${className}`}>
            <FermiMark className="w-[55%]" />
        </span>
    );
}
