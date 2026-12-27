"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { PhoneActionRow, PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { PhoneLine, phoneRow } from "@/components/mobile/shell/phone-line";
import { useLanguage } from "@/hooks/use-language";
import { baghdadDayKey } from "@/lib/order-window";
import { ordersDateLabel } from "@/lib/orders-date-label";
import { formatDayNumbers, MAIN_DATE_PRESETS, presetFor, presetRange, weekStartFor } from "@/lib/orders/date-presets";
import { cn } from "@/lib/utils";
import { useOrderStore } from "@/store/use-order-store";

interface OrdersPeriodProps {
    dateFrom: string | undefined;
    dateTo: string | undefined;
    /** The page is opening: the days the merchant left it on come with its first text. */
    opening: boolean;
    onChange: (dateFrom: string | undefined, dateTo: string | undefined) => void;
}

/** Whose days the list shows, and a sheet of the computer's own quick picks to show others. */
export function OrdersPeriod({ dateFrom, dateTo, opening, onChange }: OrdersPeriodProps) {
    const { t, language } = useLanguage();
    const chosen = useOrderStore((state) => state.datePreset);
    const setDatePreset = useOrderStore((state) => state.setDatePreset);
    const [open, setOpen] = useState(false);

    const today = baghdadDayKey();
    const weekStart = weekStartFor(language);
    const active = dateFrom ? presetFor([dateFrom, dateTo ?? dateFrom], today, weekStart, chosen) : null;
    const show = (from: string | undefined, to: string | undefined, preset: string | null) => {
        setOpen(false);
        onChange(from, to);
        setDatePreset(preset);
    };
    const allDays = t("phone.orders.period.all");

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                data-testid="phone-orders-period"
                {...(opening && phoneRow("period"))}
                className="flex h-12 max-w-[45%] shrink-0 items-center gap-1.5 rounded-full bg-[var(--card-bg)] px-4 text-[16px] font-bold text-foreground active:scale-[0.98]"
            >
                <span className={cn("truncate", opening && "in-data-filled:hidden")}>{dateFrom ? ordersDateLabel(dateFrom, dateTo, chosen, t, language) : allDays}</span>
                {opening && <PhoneLine field="label" />}
                <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
            </button>
            <PhoneActionSheet open={open} onClose={() => setOpen(false)} title={t("phone.orders.period.title")} data-testid="phone-period-sheet">
                {MAIN_DATE_PRESETS.map((preset) => {
                    const range = presetRange(preset, today, weekStart);
                    return (
                        <PhoneActionRow
                            key={preset}
                            label={t(`orders.dateLabel.${preset}`)}
                            selected={preset === active}
                            trailing={(
                                <span className="flex shrink-0 items-center gap-2 pe-1.5 text-[15px] font-medium tabular-nums text-[var(--foreground-muted)]">
                                    <bdi dir="ltr">{formatDayNumbers(range, today)}</bdi>
                                    {preset === active && <Check className="h-5 w-5 text-foreground" />}
                                </span>
                            )}
                            onClick={() => show(range[0], range[1], preset)}
                        />
                    );
                })}
                <PhoneActionRow
                    label={allDays}
                    selected={!dateFrom}
                    trailing={!dateFrom && <Check className="me-1.5 h-5 w-5 text-foreground" />}
                    onClick={() => show(undefined, undefined, null)}
                />
            </PhoneActionSheet>
        </>
    );
}
