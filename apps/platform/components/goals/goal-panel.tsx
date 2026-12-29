"use client";

import { useState } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@scheniders/ui/popover";
import { useLanguage } from "@/hooks/use-language";
import { GoalSlot } from "./goal-slot";
import { useGoalUi, type GoalOpener } from "./goal-ui-store";
import { RestBand } from "./rest-band";

/** The whole goal, as on the top of Home, opened from one of its small looks (`from`); null closes it. */
export function GoalPanel({ from, onClose }: { from: GoalOpener | null; onClose: () => void }) {
    const { t } = useLanguage();
    // Its own windows lie over it: a press in them is not a press beside it.
    const windowOpen = useGoalUi((s) => s.choosing !== null || s.recordsOpen || s.story !== null);
    // It leaves from where it came.
    const [last, setLast] = useState(from);
    if (from && from !== last) setLast(from);
    if (!last) return null;
    return (
        <Popover modal open={from !== null} onOpenChange={(open) => !open && onClose()}>
            <PopoverAnchor virtualRef={{ current: last.small }} />
            <PopoverContent
                align={last.align}
                sideOffset={10}
                collisionPadding={16}
                aria-label={t("goals.whole")}
                data-testid="goal-panel"
                onInteractOutside={(e) => windowOpen && e.preventDefault()}
                onCloseAutoFocus={(e) => {
                    e.preventDefault();
                    last.small.focus({ preventScroll: true });
                }}
                className="own-colours w-[min(760px,calc(100vw-2rem))] rounded-3xl border-0 shadow-[0_0_0_5px_var(--card-bg),0_34px_70px_-20px_rgba(29,23,21,0.55)]"
            >
                <GoalSlot Rest={RestBand} />
            </PopoverContent>
        </Popover>
    );
}
