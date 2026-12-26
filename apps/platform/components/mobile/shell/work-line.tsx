"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { PHONE_LOOK } from "./phone-look";

interface WorkLineProps {
    count: ReactNode;
    label: ReactNode;
    action: ReactNode;
    /** The one to start on: its action is the picture's gold thing. */
    gold?: boolean;
    busy?: boolean;
}

/** What a line of waiting work says, on ink: how many, of what, and the way in. The link or button around it is the caller's. */
export function WorkLine({ count, label, action, gold = false, busy = false }: WorkLineProps) {
    const { language } = useLanguage();
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;
    return (
        <>
            <span className="min-w-9 shrink-0 text-center text-[26px] font-bold leading-none tabular-nums">{count}</span>
            <span className="min-w-0 flex-1 text-[16px] font-medium leading-snug">{label}</span>
            <span
                className={cn("flex h-11 shrink-0 items-center gap-1 rounded-full px-4 text-[15px] font-bold", !gold && "bg-white/12 text-white")}
                style={gold ? { background: PHONE_LOOK.gold, color: PHONE_LOOK.ink } : undefined}
            >
                {action}
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Chevron className="h-4 w-4" />}
            </span>
        </>
    );
}
