"use client";

import "./looks.css";
import type { CSSProperties, ReactNode } from "react";
import { Dialog, DialogTitle, DialogWindowContent } from "@scheniders/ui/dialog";
import { balooArabic } from "@/app/fonts/baloo";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { cn } from "@/lib/utils";
import { useSay } from "./use-say";

/** The whole window a look opens in: its shop on a stage in the look's own
 *  colour, and a panel that says what it is and what can be done with it. */
export function LookWindow({ look, onClose, stage, panel }: {
    look: WallLook;
    onClose: () => void;
    stage: ReactNode;
    panel: ReactNode;
}) {
    const say = useSay();
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            {/* The root keeps no colour of its own: dark mode paints a window's root by its class names. */}
            <DialogWindowContent className="inset-0">
                <DialogTitle className="sr-only">{say(look.name_i18n)}</DialogTitle>
                <div className={cn("looks looks-window", balooArabic.variable)} style={{ "--ground": look.ground } as CSSProperties}>
                    {stage}
                    {panel}
                </div>
            </DialogWindowContent>
        </Dialog>
    );
}
