"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Popover, PopoverAnchor, PopoverContent } from "@scheniders/ui/popover";
import { cn } from "@/lib/utils";
import { formatOrderStamp, parseOrderStamp } from "./order-stamp";

type Translate = (key: string, params?: Record<string, string | number>) => string;

/** Week starts on Saturday, as Iraqi calendars do. */
const WEEKDAYS: Record<"ar" | "en", readonly string[]> = {
    ar: ["س", "ح", "ن", "ث", "ر", "خ", "ج"],
    en: ["Sa", "Su", "Mo", "Tu", "We", "Th", "Fr"],
};
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const pad = (n: number) => String(n).padStart(2, "0");
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** The picked one in a grid: ink on light, a tint of the dark theme's main colour on dark (the window's own «on» colours). */
const ON = "bg-[#1E1E1E] text-white dark:bg-(--primary)/14 dark:text-(--primary) dark:ring-1 dark:ring-inset dark:ring-(--primary)/40";
const CELL = "flex items-center justify-center rounded-[9px] text-[13px] font-semibold tabular-nums transition-colors";
const CHIP = "h-[30px] rounded-[9px] border border-[var(--card-border)] bg-[var(--card-bg)] px-2.5 text-[12.5px] font-bold text-foreground transition-colors hover:bg-[var(--background)]";
const NAV = "flex h-[30px] w-[30px] items-center justify-center rounded-[9px] border border-[var(--card-border)] text-muted-foreground transition-colors hover:bg-[var(--background)] hover:text-foreground";

/**
 * When the order was placed, in the New order window's header. The field
 * reads and takes `2026/12/08 09:40` (24-hour): type over it and press Enter,
 * or open the panel under it: quick picks, a month calendar (future days in
 * blue, as they postpone the order) and the hour and minute grids. The panel
 * changes nothing until «تم».
 */
export function CreateOrderDateField({
    value,
    onChange,
    t,
    language,
}: {
    value: string;
    onChange: (iso: string) => void;
    t: Translate;
    language: "ar" | "en";
}) {
    const [open, setOpen] = useState(false);
    const [text, setText] = useState(() => formatOrderStamp(new Date(value)));
    const [draft, setDraft] = useState(() => new Date(value));
    const [month, setMonth] = useState(() => new Date(new Date(value).getFullYear(), new Date(value).getMonth(), 1));
    const [invalid, setInvalid] = useState(false);
    const fieldRef = useRef<HTMLDivElement>(null);

    // The model can change the date too (a draft opened, «مسح»): the field follows it.
    const [shown, setShown] = useState(value);
    if (shown !== value) {
        setShown(value);
        setText(formatOrderStamp(new Date(value)));
        setInvalid(false);
    }

    const openPanel = () => {
        if (open) return;
        const at = parseOrderStamp(text) ?? new Date(value);
        setDraft(at);
        setMonth(new Date(at.getFullYear(), at.getMonth(), 1));
        setOpen(true);
    };

    const commit = (at: Date) => {
        onChange(at.toISOString());
        setText(formatOrderStamp(at));
        setInvalid(false);
    };

    /** Typed text: a whole valid stamp is taken; anything else goes back to the date in use. */
    const commitTyped = () => {
        const at = parseOrderStamp(text);
        if (at) {
            if (at.getTime() !== new Date(value).getTime()) commit(at);
            else setText(formatOrderStamp(at));
            setInvalid(false);
        } else {
            setText(formatOrderStamp(new Date(value)));
            setInvalid(false);
        }
    };

    const onType = (next: string) => {
        setText(next);
        const at = parseOrderStamp(next);
        setInvalid(next.trim() !== "" && !at && next.length >= 16);
        if (at) {
            setDraft(at);
            setMonth(new Date(at.getFullYear(), at.getMonth(), 1));
        }
    };

    const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
            e.preventDefault();
            commitTyped();
            setOpen(false);
        } else if (e.key === "Escape" && open) {
            e.preventDefault();
            e.stopPropagation();
            setText(formatOrderStamp(new Date(value)));
            setOpen(false);
        }
    };

    const done = () => {
        // Untouched panel: «تم» must not turn the open-time "now" into a picked date.
        if (draft.getTime() !== new Date(value).getTime()) commit(draft);
        else setText(formatOrderStamp(draft));
        setOpen(false);
    };
    const cancel = () => {
        setText(formatOrderStamp(new Date(value)));
        setOpen(false);
    };

    const setDay = (day: number) => setDraft((d) => new Date(month.getFullYear(), month.getMonth(), day, d.getHours(), d.getMinutes()));
    const setHour = (h: number) => setDraft((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, d.getMinutes()));
    const setMinute = (min: number) => setDraft((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), min));
    const quick = (offsetMs: number) => {
        const at = new Date(Date.now() + offsetMs);
        at.setSeconds(0, 0);
        commit(at);
        setOpen(false);
    };

    const today = new Date();
    const firstWeekday = (month.getDay() + 1) % 7; // Saturday = 0
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells: (number | null)[] = [...Array<null>(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
    while (cells.length % 7) cells.push(null);
    const shiftMonth = (by: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));

    return (
        <Popover
            open={open}
            onOpenChange={(next) => {
                if (next) return openPanel();
                // Clicked away: typed text counts, panel picks without «تم» do not.
                commitTyped();
                setOpen(false);
            }}
        >
            <PopoverAnchor asChild>
                <div
                    ref={fieldRef}
                    data-create-order-date=""
                    className={cn(
                        "flex h-9 w-[178px] shrink-0 items-center gap-2 rounded-xl border bg-[var(--card-bg)] px-2.5 transition-colors",
                        open ? "border-foreground ring-4 ring-foreground/[0.08]" : "border-[var(--ow-line)] hover:bg-[var(--background)]",
                        invalid && "border-red-400 ring-red-400/15",
                    )}
                >
                    <button
                        type="button"
                        onClick={() => (open ? cancel() : openPanel())}
                        aria-label={t("orders.create.date.open")}
                        aria-expanded={open}
                        className="flex shrink-0 text-muted-foreground hover:text-foreground"
                    >
                        <CalendarDays className="h-4 w-4" />
                    </button>
                    <input
                        dir="ltr"
                        value={text}
                        inputMode="numeric"
                        spellCheck={false}
                        aria-label={t("orders.create.date.label")}
                        placeholder="yyyy/mm/dd hh:mm"
                        onChange={(e) => onType(e.target.value)}
                        onFocus={openPanel}
                        onClick={openPanel}
                        onBlur={(e) => {
                            // Moving into the panel keeps the typed text for «تم»; leaving both commits it.
                            const into = e.relatedTarget as HTMLElement | null;
                            if (into?.closest("[data-create-order-date-panel]")) return;
                            if (!open) commitTyped();
                        }}
                        onKeyDown={onKeyDown}
                        className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-[13.5px] font-bold tracking-[0.02em] text-foreground shadow-none outline-none ring-0 tabular-nums focus:shadow-none! focus-visible:outline-none!"
                    />
                </div>
            </PopoverAnchor>
            <PopoverContent
                align="start"
                sideOffset={8}
                collisionPadding={12}
                data-create-order-date-panel=""
                className="z-[70] w-[624px] rounded-[20px] border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[0_24px_60px_-18px_rgba(40,30,15,0.35)]"
                onOpenAutoFocus={(e) => e.preventDefault()}
                onInteractOutside={(e) => {
                    if (fieldRef.current?.contains(e.target as Node)) e.preventDefault();
                }}
            >
                <div className="flex flex-col gap-3.5">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex gap-1.5">
                            <button type="button" className={CHIP} onClick={() => quick(0)}>{t("orders.create.date.now")}</button>
                            <button type="button" className={CHIP} onClick={() => quick(-HOUR_MS)}>{t("orders.create.date.hourAgo")}</button>
                            <button type="button" className={CHIP} onClick={() => quick(-DAY_MS)}>{t("orders.create.date.yesterday")}</button>
                            <button type="button" className={CHIP} onClick={() => quick(DAY_MS)}>{t("orders.create.date.tomorrow")}</button>
                        </div>
                        <span className="text-xs text-muted-foreground">{t("orders.create.date.hint")}</span>
                    </div>

                    <div dir="ltr" className="flex gap-4">
                        <div className="flex w-[290px] shrink-0 flex-col gap-2">
                            <div className="flex items-center justify-between">
                                <button type="button" className={NAV} onClick={() => shiftMonth(-1)} aria-label={t("orders.create.date.prevMonth")}>
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                                <b className="text-[15px] font-extrabold tabular-nums text-foreground">{month.getFullYear()} / {pad(month.getMonth() + 1)}</b>
                                <button type="button" className={NAV} onClick={() => shiftMonth(1)} aria-label={t("orders.create.date.nextMonth")}>
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>
                            <div className="grid grid-cols-7 gap-[3px]" role="grid">
                                {WEEKDAYS[language].map((d) => (
                                    <span key={d} className="pb-0.5 text-center text-[11px] font-bold text-muted-foreground">{d}</span>
                                ))}
                                {cells.map((day, i) => {
                                    if (day === null) return <span key={`e${i}`} />;
                                    const at = new Date(month.getFullYear(), month.getMonth(), day);
                                    const picked = sameDay(at, draft);
                                    const isToday = sameDay(at, today);
                                    const future = !isToday && at.getTime() > today.getTime();
                                    return (
                                        <button
                                            key={day}
                                            type="button"
                                            onClick={() => setDay(day)}
                                            aria-pressed={picked}
                                            className={cn(
                                                CELL,
                                                "h-[33px]",
                                                picked
                                                    ? cn(ON, "font-extrabold")
                                                    : isToday
                                                        ? "font-extrabold text-green-700 ring-[1.5px] ring-inset ring-green-600 hover:bg-green-50 dark:text-green-400 dark:ring-green-500 dark:hover:bg-green-500/10"
                                                        : future
                                                            ? "bg-blue-50/80 text-blue-700 hover:bg-blue-100 dark:bg-blue-400/10 dark:text-blue-300 dark:hover:bg-blue-400/20"
                                                            : "text-foreground hover:bg-[var(--background)]",
                                            )}
                                        >
                                            {day}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="w-px shrink-0 bg-[var(--card-border)]" />

                        <div className="flex min-w-0 flex-1 gap-3">
                            <div className="flex flex-[1.8] flex-col gap-2">
                                <b className="flex h-[30px] items-center text-[12.5px] font-bold text-muted-foreground">{t("orders.create.date.hour")}</b>
                                <div className="grid grid-cols-4 gap-[3px]">
                                    {HOURS.map((h) => (
                                        <button key={h} type="button" onClick={() => setHour(h)} aria-pressed={draft.getHours() === h} className={cn(CELL, "h-[30px]", draft.getHours() === h ? ON : "text-foreground hover:bg-[var(--background)]")}>
                                            {pad(h)}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="w-px shrink-0 bg-[var(--card-border)]" />
                            <div className="flex flex-1 flex-col gap-2">
                                <b className="flex h-[30px] items-center text-[12.5px] font-bold text-muted-foreground">{t("orders.create.date.minute")}</b>
                                <div className="grid grid-cols-2 gap-[3px]">
                                    {MINUTES.map((min) => (
                                        <button key={min} type="button" onClick={() => setMinute(min)} aria-pressed={draft.getMinutes() === min} className={cn(CELL, "h-[30px]", draft.getMinutes() === min ? ON : "text-foreground hover:bg-[var(--background)]")}>
                                            {pad(min)}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    <p className="flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-[12.5px] font-semibold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                        <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                        {t("orders.create.date.futureNote")}
                    </p>

                    <div className="flex items-center justify-between gap-3">
                        <span dir="ltr" className="font-mono text-[15px] font-extrabold tabular-nums text-foreground">{formatOrderStamp(draft)}</span>
                        <div className="flex gap-2">
                            <button type="button" onClick={cancel} className="h-9 rounded-[11px] border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 text-[13px] font-bold text-foreground hover:bg-[var(--background)]">
                                {t("common.cancel")}
                            </button>
                            <button type="button" onClick={done} className="h-9 rounded-[11px] bg-[#1E1E1E] px-5 text-[13px] font-extrabold text-white hover:bg-black dark:bg-(--primary) dark:text-(--primary-fg) dark:hover:bg-(--button-primary-hover)">
                                {t("orders.create.date.done")}
                            </button>
                        </div>
                    </div>
                </div>
            </PopoverContent>
        </Popover>
    );
}
