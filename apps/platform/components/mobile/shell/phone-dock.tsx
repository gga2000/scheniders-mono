"use client";

import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";
import { PHONE_LOOK } from "./phone-look";

/** The one thing a screen waits for. */
export const DOCK_GOLD = "flex min-h-[62px] min-w-0 flex-1 items-center justify-center gap-2.5 rounded-[22px] px-4 text-[19px] font-extrabold active:scale-[0.99] disabled:opacity-60 [&_svg]:h-[22px] [&_svg]:w-[22px]";
export const goldStyle = { background: PHONE_LOOK.gold, color: PHONE_LOOK.ink };
/** What stands beside it. */
export const DOCK_QUIET = "flex min-h-[54px] min-w-0 flex-1 items-center justify-center gap-2 rounded-[18px] bg-white/12 px-3 text-[16px] font-bold text-white active:scale-[0.98] disabled:opacity-50 [&_svg]:h-5 [&_svg]:w-5";

/** The ink under a phone sheet's page, over the phone's own bottom edge: where the thumb already is. */
export function PhoneDock({ className, style, ...props }: ComponentPropsWithoutRef<"div">) {
    return (
        <div
            className={cn("relative z-10 shrink-0 rounded-t-[28px] px-3 pt-3.5 text-white", className)}
            style={{ background: PHONE_LOOK.ink, paddingBottom: "max(0.875rem, env(safe-area-inset-bottom))", ...style }}
            {...props}
        />
    );
}
