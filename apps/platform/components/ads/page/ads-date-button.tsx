"use client";

import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { ordersDateLabel } from "@/lib/orders-date-label";
import { formatDayNumbers } from "@/lib/orders/date-presets";
import { baghdadDayKey } from "@/lib/order-window";
import type { DayRange } from "@/lib/ads-report";
import { BUTTON } from "./ads-ui";

// The picker is the orders page's own (#1701), loaded when first opened.
const OrdersDatePicker = dynamic(() => import("@/components/orders/date-picker/orders-date-picker").then((m) => m.OrdersDatePicker), { ssr: false });

interface AdsDateButtonProps {
    range: DayRange;
    preset: string | null;
    onChange: (range: DayRange, preset: string | null) => void;
}

const GAP = 8;
const EDGE = 16;

/** The range on the page header: its name and its days, opening the orders date picker. */
export function AdsDateButton({ range, preset, onChange }: AdsDateButtonProps) {
    const { t, language } = useLanguage();
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
    const button = useRef<HTMLButtonElement>(null);
    const panel = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        if (!open || !button.current) return;
        const rect = button.current.getBoundingClientRect();
        setPos({ top: rect.bottom + GAP, right: Math.max(EDGE, document.documentElement.clientWidth - rect.right) });
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const close = (event: MouseEvent) => {
            const target = event.target as Node;
            if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
        };
        const escape = (event: KeyboardEvent) => {
            if (event.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", close);
        document.addEventListener("keydown", escape);
        return () => {
            document.removeEventListener("mousedown", close);
            document.removeEventListener("keydown", escape);
        };
    }, [open]);

    const name = ordersDateLabel(range.since, range.until, preset, t, language);
    const days = formatDayNumbers([range.since, range.until], baghdadDayKey());

    return (
        <>
            <button ref={button} type="button" onClick={() => setOpen((o) => !o)} className={BUTTON} aria-expanded={open} data-testid="ads-date">
                <CalendarDays className="size-4" aria-hidden="true" />
                <span>{name}</span>
                {name !== days && <span className="tabular-nums text-muted" dir="ltr">{days}</span>}
                <ChevronDown className="size-4 text-muted" aria-hidden="true" />
            </button>
            {open &&
                pos &&
                createPortal(
                    <div ref={panel} className="fixed z-[9999]" style={{ top: pos.top, right: pos.right }}>
                        <OrdersDatePicker
                            dateFrom={range.since}
                            dateTo={range.until}
                            preset={preset}
                            onDateChange={(from, to, picked) => {
                                if (from) onChange({ since: from, until: to ?? from }, picked ?? null);
                                setOpen(false);
                            }}
                        />
                    </div>,
                    document.body,
                )}
        </>
    );
}
