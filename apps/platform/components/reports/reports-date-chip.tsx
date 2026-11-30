"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { CalendarDays, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useLanguage } from "@/hooks/use-language";
import { ordersDateLabel } from "@/lib/orders-date-label";

// The Orders picker, loaded when first opened: most visits never change the range.
const OrdersDatePicker = dynamic(
    () => import("@/components/orders/date-picker/orders-date-picker").then((mod) => ({ default: mod.OrdersDatePicker })),
    { ssr: false },
);

/** The report's days as the Orders picker speaks them: Baghdad day keys and the pick that named them. */
export interface ReportDays {
    from: string;
    to: string;
    preset: string | null;
}

interface ReportsDateChipProps {
    days: ReportDays;
    onChange: (days: ReportDays) => void;
}

/** The date chip of the page header: the same picker and the same label as Orders. */
export function ReportsDateChip({ days, onChange }: ReportsDateChipProps) {
    const { t, language } = useLanguage();
    const [open, setOpen] = useState(false);
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
                className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2.5 text-[13px] font-medium text-foreground transition-colors hover:border-stone-400"
                data-testid="reports-date"
            >
                <CalendarDays className="size-4" aria-hidden="true" />
                <span className="whitespace-nowrap">{ordersDateLabel(days.from, days.to, days.preset, t, language)}</span>
                <ChevronDown className="size-3.5 text-muted" aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={8} className="w-auto border-0 bg-transparent p-0 shadow-none">
                <OrdersDatePicker
                    dateFrom={days.from}
                    dateTo={days.to}
                    preset={days.preset}
                    allowAll={false}
                    onDateChange={(from, to, preset) => {
                        if (!from) return;
                        onChange({ from, to: to ?? from, preset: preset ?? null });
                        setOpen(false);
                    }}
                />
            </PopoverContent>
        </Popover>
    );
}
