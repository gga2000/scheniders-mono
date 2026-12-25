"use client";

import { Compass } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { GuideRing } from "./guide-ring";
import { useGuidePillBottom, useGuideSetup } from "./guide-setup-store";
import { GuideSideButton } from "./guide-side-button";

/** The guide's progress and the way back to its card: in the side bar where there is one, else in the corner. */
export function GuidePill({
    label,
    done,
    total,
    onOpen,
    left,
}: {
    /** Clears the app sidebar where there is one. */
    left: number;
    label: string;
    done: number;
    total: number;
    /** Set while the card is hidden: the pill brings it back. */
    onOpen?: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const bottom = useGuidePillBottom();
    const inSideBar = useGuideSetup((s) => s.sideSlot !== null);
    if (inSideBar) return <GuideSideButton label={label} done={done} total={total} onClick={onOpen} testId="merchant-guide-pill" />;

    const body = (
        <>
            <GuideRing done={done} total={total} />
            <span dir={dir}>
                {label} · {t("guide.progressDone", { done, total })}
            </span>
            {onOpen && (
                <span className="inline-flex items-center gap-1 text-[var(--nav-accent)]">
                    <Compass className="h-4 w-4" aria-hidden="true" />
                    {t("guide.show")}
                </span>
            )}
        </>
    );
    const cls =
        "fixed z-[46] inline-flex h-11 items-center gap-2.5 rounded-full bg-neutral-900 px-4 text-sm text-white shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)] dark:ring-1 dark:ring-white/10";
    const pill = onOpen ? (
        <button
            type="button"
            onClick={onOpen}
            data-testid="merchant-guide-pill"
            style={{ left, bottom }}
            className={`${cls} hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]`}
        >
            {body}
        </button>
    ) : (
        <div data-testid="merchant-guide-pill" style={{ left, bottom }} className={cls} role="status">
            {body}
        </div>
    );
    // The pill floats over the page's last 68 px. The in-flow spacer lets the
    // last row scroll clear of it (it hid the Reports funnel's last label).
    return (
        <>
            <div aria-hidden="true" className="h-20" />
            {pill}
        </>
    );
}
