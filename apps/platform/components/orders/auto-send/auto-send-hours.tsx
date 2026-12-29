"use client";

import { Moon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { FollowUpWindow } from "@/lib/follow-up-window";
import { formatTime } from "@/lib/order-format-utils";
import { cn } from "@/lib/utils";
import { BotChoice } from "./bot-choice";

const START_HOURS = Array.from({ length: 24 }, (_, h) => h);
const END_HOURS = Array.from({ length: 24 }, (_, h) => h + 1);

/** The panel's footer: the Baghdad hours the reminder and the discount may go out in. */
export function AutoSendHours({ window, onChange, disabled }: { window: FollowUpWindow; onChange: (next: FollowUpWindow) => void; disabled: boolean }) {
    const { t, language } = useLanguage();
    // An hour of the Baghdad day as the app writes times ("10:00 ص"); 24 is midnight.
    const hour = (h: number) => formatTime(new Date(Date.UTC(2026, 0, 1, h - 3)), language);
    return (
        <div className={cn("flex flex-col gap-1.5 border-t border-(--card-border) px-[18px] py-3", disabled && "opacity-55")}>
            <div className="flex items-center gap-2 max-md:flex-wrap">
                <Moon className="h-4 w-4 shrink-0 text-stone-600 dark:text-stone-300" strokeWidth={2.2} aria-hidden="true" />
                <span className="flex-1 text-[14px] font-bold text-foreground max-md:basis-[80%] max-md:text-[16px]">{t("orders.bot.hours.title")}</span>
                <BotChoice
                    value={window.start_hour}
                    options={START_HOURS}
                    render={hour}
                    label={t("orders.bot.hours.from")}
                    menuTitle={t("orders.bot.hours.from")}
                    disabled={disabled}
                    isOptionDisabled={(h) => h >= window.end_hour}
                    onChange={(start_hour) => onChange({ ...window, start_hour })}
                />
                <span className="text-[13px] text-muted-foreground max-md:text-[15px]">{t("orders.bot.hours.to")}</span>
                <BotChoice
                    value={window.end_hour}
                    options={END_HOURS}
                    render={hour}
                    label={t("orders.bot.hours.until")}
                    menuTitle={t("orders.bot.hours.until")}
                    disabled={disabled}
                    isOptionDisabled={(h) => h <= window.start_hour}
                    onChange={(end_hour) => onChange({ ...window, end_hour })}
                />
            </div>
            <span className="text-[12.5px] leading-snug text-muted-foreground max-md:text-[14px]">{t("orders.bot.hours.hint")}</span>
        </div>
    );
}
