"use client";

import type { ReactNode } from "react";
import { INK_EDGE, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { WorkLine } from "@/components/mobile/shell/work-line";
import { useLanguage } from "@/hooks/use-language";
import type { RunStatus } from "@/lib/orders/order-run";
import { cn } from "@/lib/utils";

interface RunStripProps {
    status: RunStatus;
    count: number;
    busy: boolean;
    onStart: () => void;
    /** The block's foot, tucked under the strip. */
    children?: ReactNode;
}

/** How the strip looks, on PHONE_LOOK.ink. */
export const RUN_STRIP = cn(INK_EDGE, "flex min-h-[68px] w-full items-center gap-3 rounded-[24px] px-3 text-start text-white active:scale-[0.99]");

/** Over the list: how many orders wait for a call, and the button that opens them one after another. */
export function RunStrip({ status, count, busy, onStart, children }: RunStripProps) {
    const { t } = useLanguage();
    return (
        <div>
            <button
                type="button"
                onClick={onStart}
                disabled={busy}
                data-testid="phone-run-start"
                className={cn(RUN_STRIP, "relative z-[1]")}
                style={{ background: PHONE_LOOK.ink }}
            >
                <WorkLine count={count} label={t(`phone.home.need.${status}`)} action={t("phone.home.start")} gold busy={busy} />
            </button>
            {children}
        </div>
    );
}
