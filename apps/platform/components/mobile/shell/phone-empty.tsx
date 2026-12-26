"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { PHONE_DISPLAY } from "./phone-look";

interface PhoneEmptyProps {
    /** Which screen this is, for tests. */
    name: string;
    icon: LucideIcon;
    title: string;
    text?: string;
    action?: { label: string; onClick: () => void };
    /** Something went wrong: said to a screen reader at once. */
    alert?: boolean;
}

/** What stands where a phone page's list goes when there is no list: why, and the way out when there is one. */
export function PhoneEmpty({ name, icon: Icon, title, text, action, alert = false }: PhoneEmptyProps) {
    return (
        <div role={alert ? "alert" : undefined} data-empty-state={name} className="flex flex-col items-center px-8 py-16 text-center">
            <span aria-hidden="true" className="grid h-20 w-20 place-items-center rounded-full bg-[var(--card-bg)] text-foreground">
                <Icon className="h-9 w-9" />
            </span>
            <h2 className={cn(PHONE_DISPLAY, "mt-5 text-[22px] font-bold leading-tight text-foreground")}>{title}</h2>
            {text && <p className="mt-1.5 max-w-[34ch] text-[16px] leading-relaxed text-[var(--foreground-muted)]">{text}</p>}
            {action && (
                <button type="button" onClick={action.onClick} className="mt-5 min-h-[52px] rounded-full bg-foreground px-7 text-[17px] font-bold text-background active:scale-[0.98]">
                    {action.label}
                </button>
            )}
        </div>
    );
}
