"use client";

import type { ReactNode, Ref } from "react";
import { createPortal } from "react-dom";
import { Flame } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { GuideRing } from "./guide-ring";
import { useGuideSetup } from "./guide-setup-store";

/**
 * The guide inside the app's side bar, above the bell: a ring with its count,
 * so nothing floats over the page. Folded it is the ring over «3/8»; open it
 * is a row with the guide's name. Only drawn where the side bar is; elsewhere
 * (phones, the store editor) the guide keeps its floating button.
 */
export function GuideSideButton({
    label,
    done,
    total,
    streak = 0,
    onClick,
    expanded,
    testId,
    boxRef,
    children,
}: {
    label: string;
    done: number;
    total: number;
    /** Days in a row with a step done; shown from two up while the bar is open. */
    streak?: number;
    /** Left out while there is nothing to open: the guide's card is already on screen. */
    onClick?: () => void;
    expanded?: boolean;
    testId: string;
    /** Around the button and its panel, to tell a press outside both. */
    boxRef?: Ref<HTMLDivElement>;
    /** A panel that opens beside the bar. */
    children?: ReactNode;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const slot = useGuideSetup((s) => s.sideSlot);
    const folded = useGuideSetup((s) => s.sideFolded);
    if (!slot) return null;

    const name = `${label} · ${t("guide.progressDone", { done, total })}`;
    const cls = cn(
        "flex items-center rounded-xl text-white",
        folded ? "w-10 flex-col gap-0.5 py-1.5" : "h-10 w-full gap-3 px-3",
    );
    const body = (
        <>
            <GuideRing done={done} total={total} color="var(--nav-accent)" />
            {!folded && <span dir={dir} className="min-w-0 flex-1 truncate text-left text-sm font-medium">{label}</span>}
            {!folded && streak > 1 && (
                <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-[#ffd29a]" title={`${streak} ${t("guide.day.streak")}`}>
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    {streak}
                </span>
            )}
            <span className={cn("font-semibold leading-none tabular-nums text-[var(--nav-accent)]", folded ? "text-[10px]" : "text-xs")}>
                {done}/{total}
            </span>
        </>
    );

    return createPortal(
        <div ref={boxRef} className={cn("relative", !folded && "w-full")}>
            {children}
            {onClick ? (
                <button
                    type="button"
                    onClick={onClick}
                    aria-expanded={expanded}
                    aria-label={name}
                    title={name}
                    data-testid={testId}
                    className={cn(cls, "transition-colors hover:bg-white/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nav-accent)]", expanded && "bg-white/10")}
                >
                    {body}
                </button>
            ) : (
                <div role="status" aria-label={name} title={name} data-testid={testId} className={cls}>{body}</div>
            )}
        </div>,
        slot,
    );
}
