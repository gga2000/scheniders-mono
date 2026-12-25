"use client";

import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Maximize2, Minimize2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { useLgWindow } from "@/hooks/use-phone-screen";
import { useOrderListDays } from "@/hooks/use-order-list-days";
import { listDayCounts, listOrdersIn, mergeListDays } from "@/lib/orders/list-days";
import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import {
    EXTRA_DATE_PRESETS,
    daySpan,
    formatDayNumbers,
    monthEnd,
    monthOf,
    monthStart,
    presetFor,
    presetRange,
    shiftMonth,
    weekStartFor,
    type DatePreset,
    type DayRange,
    type MonthRef,
} from "@/lib/orders/date-presets";
import { MonthGrid } from "./month-grid";
import { PresetRail } from "./preset-rail";

interface OrdersDatePickerProps {
    dateFrom?: string;
    dateTo?: string;
    /** The pick the merchant chose last, so it stays lit when two picks share a range. */
    preset?: string | null;
    onDateChange: (from: string | undefined, to: string | undefined, preset?: string) => void;
    /** Show «كل الطلبات», which clears the range. Reports always need a range, so they turn it off. */
    allowAll?: boolean;
    /** The host is a popover that keeps itself on screen, so the panel does not move on its own. */
    inPopover?: boolean;
}

const WIDE_KEY = "ordersDatePickerWide";
const LOCALE = { ar: "ar-IQ-u-nu-latn", en: "en-US" } as const;
const EDGE = 16;
/** Tailwind's `sm`: narrower than this the quick picks sit above the month, not beside it. */
const PHONE_WIDTH = 640;

/** Where a panel of `size` that would open at `at` has to start to stay inside `room`. */
const onScreen = (at: number, size: number, room: number) => Math.max(EDGE, Math.min(at, room - EDGE - size));

/** Expanded or not is this person's choice, so it lives in this browser. */
function readWide(): boolean {
    if (typeof window === "undefined") return false;
    try {
        return window.localStorage.getItem(WIDE_KEY) === "1";
    } catch {
        return false;
    }
}

function saveWide(wide: boolean) {
    try {
        window.localStorage.setItem(WIDE_KEY, wide ? "1" : "0");
    } catch {
        // Not remembered when storage is blocked; the picker still expands for now.
    }
}

const ordered = (a: string, b: string): DayRange => (a <= b ? [a, b] : [b, a]);

/**
 * The orders page's date picker (Ali's concept A, 2026-11-29): quick picks
 * down the side with the days each covers, «من» and «إلى» boxes, and a month
 * written as numbers. «كبّر» opens two months with a bar under each day for
 * its orders, a count on every pick and the total before «تطبيق»; it stays
 * expanded for this person until «صغّر». Two months need a window 1024 px wide:
 * a tablet held upright and a phone always show one.
 *
 * A pick applies at once. Two clicks on the calendar make a range, a
 * double-click shows one day, and a click on «من» or «إلى» changes only that
 * end. Days are Baghdad days, as the list counts them.
 */
export function OrdersDatePicker({ dateFrom, dateTo, preset, onDateChange, allowAll = true, inPopover = false }: OrdersDatePickerProps) {
    const { t, language } = useLanguage();
    const weekStart = weekStartFor(language);
    const [today] = useState(() => baghdadDayKey());
    const [from, setFrom] = useState<string | null>(dateFrom ?? null);
    const [to, setTo] = useState<string | null>(dateFrom ? (dateTo ?? dateFrom) : null);
    const [hover, setHover] = useState<string | null>(null);
    const [editing, setEditing] = useState<"from" | "to" | null>(null);
    const roomForTwo = useLgWindow() === true;
    const [wantsWide, setWantsWide] = useState(readWide);
    const wide = roomForTwo && wantsWide;
    const [right, setRight] = useState<MonthRef>(() => monthOf(dateTo ?? dateFrom ?? today));
    const [slide, setSlide] = useState<"next" | "prev" | null>(null);
    const [moreOpen, setMoreOpen] = useState(() => {
        const opened = dateFrom ? presetFor([dateFrom, dateTo ?? dateFrom], today, weekStart, preset) : null;
        return opened !== null && EXTRA_DATE_PRESETS.includes(opened);
    });
    const [tip, setTip] = useState<{ day: string; x: number; y: number } | null>(null);
    const [shift, setShift] = useState({ x: 0, y: 0 });
    const rootRef = useRef<HTMLDivElement>(null);

    const left = shiftMonth(right, -1);
    const firstShown = monthStart(wide ? left : right);

    // Counts are fetched only for the expanded picker: the last year for the
    // picks, any older months on screen, and the days after today on screen,
    // whose lists hold the orders postponed to them.
    const yearAgo = presetRange("pastYear", today, weekStart)[0];
    const recent = useOrderListDays(yearAgo, today, wide);
    const olderTo = monthEnd(right) < yearAgo ? monthEnd(right) : addDaysToDayKey(yearAgo, -1);
    const olderNeeded = wide && firstShown < yearAgo;
    const older = useOrderListDays(firstShown, olderTo, olderNeeded);
    const lastShown = monthEnd(right);
    const laterNeeded = wide && lastShown > today;
    const later = useOrderListDays(addDaysToDayKey(today, 1), lastShown, laterNeeded);
    // The list's own rule (get_orders_list_days): a day counts what its list
    // shows, and a range counts a postponed order once, not on each of its days.
    const listDays = useMemo(
        () => (wide && recent.data
            ? mergeListDays(olderNeeded ? older.data : undefined, laterNeeded ? later.data : undefined, recent.data)
            : null),
        [wide, recent.data, older.data, olderNeeded, later.data, laterNeeded],
    );
    const counts = useMemo(() => (listDays ? listDayCounts(listDays) : null), [listDays]);
    const countsFrom = olderNeeded && older.data ? firstShown : yearAgo;
    /** The last day the counts are whole for: today, or the last day on screen once its days are read. */
    const countsTo = laterNeeded && later.data ? lastShown : today;
    const countsFailed = recent.isError || (olderNeeded && older.isError) || (laterNeeded && later.isError);

    const fmtWeekday = useMemo(() => new Intl.DateTimeFormat(LOCALE[language], { weekday: "long", timeZone: "UTC" }), [language]);
    const weekdays = useMemo(() => {
        const narrow = new Intl.DateTimeFormat(LOCALE[language], { weekday: "narrow", timeZone: "UTC" });
        // 1 Nov 2026 is a Sunday: count the week's first day on from it.
        return Array.from({ length: 7 }, (_, i) => narrow.format(Date.UTC(2026, 10, 1 + ((weekStart + i) % 7))));
    }, [language, weekStart]);
    const weekdayOf = (day: string) => fmtWeekday.format(Date.parse(`${day}T00:00:00Z`));
    const dayNumbers = (day: string) => formatDayNumbers([day, day], today);

    // Keep the panel on screen when the date button sits near an edge: its host
    // is placed at the button, so measure from the host, not the (already
    // moved) panel. A popover is still finding its place at this point.
    useLayoutEffect(() => {
        const el = rootRef.current;
        const host = el?.parentElement;
        if (!el || !host || inPopover) return;
        const at = host.getBoundingClientRect();
        setShift({
            x: at.left - onScreen(at.left, el.offsetWidth, window.innerWidth),
            y: window.innerWidth < PHONE_WIDTH ? at.top - onScreen(at.top, el.offsetHeight, window.innerHeight) : 0,
        });
    }, [wide, moreOpen, inPopover]);

    const shown: { range: DayRange | null; preview: boolean } = (() => {
        if (!from) return { range: null, preview: false };
        if (hover && editing === "from" && to) return { range: ordered(hover, to), preview: true };
        if (hover && (to === null || editing === "to")) return { range: ordered(from, hover), preview: true };
        return { range: [from, to ?? from], preview: false };
    })();
    const choosingEnd = from !== null && (to === null || editing === "to");
    const active = from && to ? presetFor([from, to], today, weekStart, preset) : null;

    // The busiest day on screen that the counts cover: a day before countsFrom
    // holds only the orders postponed into the window, so it never sets the scale.
    const max = (() => {
        if (!counts) return 1;
        const first = monthStart(wide ? left : right);
        const from = first > countsFrom ? first : countsFrom;
        const last = lastShown < countsTo ? lastShown : countsTo;
        return Math.max(1, ...Object.entries(counts).filter(([day]) => day >= from && day <= last).map(([, n]) => n));
    })();

    const pick = (day: string) => {
        if (editing === "from" && from) {
            setFrom(day);
            if (to && day > to) setTo(day);
        } else if (editing === "to" && from) {
            const [a, b] = ordered(from, day);
            setFrom(a);
            setTo(b);
        } else if (from === null || to !== null) {
            setFrom(day);
            setTo(null);
        } else {
            const [a, b] = ordered(from, day);
            setFrom(a);
            setTo(b);
        }
        setEditing(null);
        setHover(null);
    };

    const apply = (range: DayRange, chosen?: DatePreset) => {
        onDateChange(range[0], range[1], chosen ?? presetFor(range, today, weekStart) ?? "custom");
    };

    const hoverDay = (day: string, cell: HTMLElement) => {
        if (from && (to === null || editing !== null)) setHover(day);
        const root = rootRef.current;
        if (!wide || !root) return;
        const r = cell.getBoundingClientRect();
        const box = root.getBoundingClientRect();
        setTip({ day, x: r.left - box.left + r.width / 2, y: r.top - box.top - 6 });
    };

    const leaveMonths = () => {
        setHover(null);
        setTip(null);
    };

    const goMonth = (step: 1 | -1) => {
        setRight(shiftMonth(right, step));
        setSlide(step > 0 ? "next" : "prev");
        setTip(null);
    };

    const toggleWide = () => {
        saveWide(!wide);
        setWantsWide(!wide);
        setTip(null);
    };

    const field = (which: "from" | "to", day: string | null) => {
        const on = editing === which || (editing === null && (which === "to") === choosingEnd);
        return (
            <button
                type="button"
                onClick={() => {
                    setEditing(which);
                    setHover(null);
                }}
                className={cn(
                    "flex w-[132px] flex-col rounded-xl border px-3 pb-2 pt-[7px] text-right transition-[border-color,box-shadow] duration-150 max-sm:w-auto max-sm:flex-1",
                    on
                        ? "border-[var(--nav-accent-deep)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--nav-accent)_30%,transparent)]"
                        : "border-black/[0.08] hover:border-black/20 dark:border-white/10 dark:hover:border-white/25",
                )}
            >
                <span className="text-[11px] font-semibold text-muted-foreground">
                    {t(which === "from" ? "orders.datePicker.from" : "orders.datePicker.to")}
                    {day && ` · ${weekdayOf(day)}`}
                </span>
                {day ? (
                    <span className="text-[17px] font-semibold tabular-nums tracking-tight [direction:ltr] [unicode-bidi:isolate]">{dayNumbers(day)}</span>
                ) : (
                    <span className="py-0.5 text-sm font-medium text-muted-foreground/60">{t("orders.datePicker.pickDay")}</span>
                )}
            </button>
        );
    };

    const navButton = (step: 1 | -1, className?: string) => (
        <button
            type="button"
            onClick={() => goMonth(step)}
            aria-label={t(step > 0 ? "orders.datePicker.nextMonth" : "orders.datePicker.prevMonth")}
            className={cn(
                "grid h-[34px] w-[34px] place-items-center rounded-[11px] text-muted-foreground transition-colors hover:bg-black/[0.05] hover:text-foreground dark:hover:bg-white/[0.08]",
                className,
            )}
        >
            {step > 0 ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
    );

    const monthTitle = (ref: MonthRef) => (
        <span className="text-[15px] font-semibold tabular-nums [direction:ltr] [unicode-bidi:isolate]">
            {ref.month + 1}
            <small className="ml-1.5 text-xs font-medium text-muted-foreground">/ {ref.year}</small>
        </span>
    );

    const month = (ref: MonthRef): ReactNode => (
        <div
            key={`${ref.year}-${ref.month}`}
            className={cn(
                slide === "next" && "animate-in fade-in-0 slide-in-from-right-3 duration-300 motion-reduce:animate-none",
                slide === "prev" && "animate-in fade-in-0 slide-in-from-left-3 duration-300 motion-reduce:animate-none",
            )}
        >
            <MonthGrid
                month={ref}
                weekStart={weekStart}
                today={today}
                weekdays={weekdays}
                range={shown.range}
                preview={shown.preview}
                counts={counts}
                countsFrom={countsFrom}
                countsTo={countsTo}
                max={max}
                onPick={pick}
                onApplyDay={(day) => apply([day, day])}
                onHover={hoverDay}
            />
        </div>
    );

    const [a, b] = shown.range ?? [null, null];
    // A range into the days ahead counts the orders postponed to them too, once
    // those days are read; it is not cut at today.
    const rangeOrders = listDays && a && b && a >= countsFrom && b <= countsTo ? listOrdersIn(listDays, [a, b]) : null;

    return (
        <div
            ref={rootRef}
            style={shift.x || shift.y ? { transform: `translate(${-shift.x}px, ${-shift.y}px)` } : undefined}
            className="sb-bidi relative flex w-max rounded-[22px] border border-black/[0.06] bg-white text-foreground shadow-[0_1px_2px_rgba(30,28,10,0.05),0_14px_34px_-10px_rgba(30,28,10,0.18),0_40px_70px_-30px_rgba(30,28,10,0.22)] dark:border-white/[0.08] dark:bg-[#1C1C1F] dark:shadow-[0_28px_60px_-16px_rgba(0,0,0,0.7)] max-sm:w-[calc(100vw-2rem)] max-sm:flex-col"
        >
            <PresetRail
                today={today}
                weekStart={weekStart}
                active={active}
                listDays={listDays}
                countsFrom={countsFrom}
                countsLoading={wide && recent.isPending}
                wide={wide}
                moreOpen={moreOpen}
                onToggleMore={() => setMoreOpen(!moreOpen)}
                onPick={(chosen) => apply(presetRange(chosen, today, weekStart), chosen)}
            />

            <section className="flex flex-col px-[18px] py-4 max-sm:px-3.5">
                <div className="mb-3.5 flex items-stretch gap-2">
                    {field("from", shown.range?.[0] ?? null)}
                    <ArrowRight className="h-4 w-4 self-center text-muted-foreground/50" aria-hidden />
                    {field("to", to !== null || shown.preview ? (shown.range?.[1] ?? null) : null)}
                    {roomForTwo && <button
                        type="button"
                        onClick={toggleWide}
                        title={t("orders.datePicker.expandHint")}
                        aria-pressed={wide}
                        className={cn(
                            "ml-auto inline-flex items-center gap-1.5 self-center rounded-[11px] border px-3 py-2 text-[13px] font-semibold transition-colors",
                            wide
                                ? "border-transparent bg-neutral-900 text-white dark:bg-[var(--nav-accent)] dark:text-[var(--nav-accent-fg)]"
                                : "border-black/[0.08] hover:bg-black/[0.03] dark:border-white/10 dark:hover:bg-white/[0.05]",
                        )}
                    >
                        {wide ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                        {t(wide ? "orders.datePicker.collapse" : "orders.datePicker.expand")}
                    </button>}
                </div>

                <div onMouseLeave={leaveMonths}>
                    {wide ? (
                        <div className="relative flex gap-[26px]">
                            {navButton(-1, "absolute -left-1 top-0 z-[2]")}
                            <div>
                                <div className="mb-2 flex h-[34px] items-center justify-center">{monthTitle(left)}</div>
                                {month(left)}
                            </div>
                            <div>
                                <div className="mb-2 flex h-[34px] items-center justify-center">{monthTitle(right)}</div>
                                {month(right)}
                            </div>
                            {navButton(1, "absolute -right-1 top-0 z-[2]")}
                        </div>
                    ) : (
                        <>
                            <div className="mb-2 flex items-center justify-between">
                                {navButton(-1)}
                                {monthTitle(right)}
                                {navButton(1)}
                            </div>
                            {month(right)}
                        </>
                    )}
                </div>

                <div className="mt-auto pt-2">
                    <div className="flex items-center gap-2 border-t border-black/[0.06] pt-3.5 dark:border-white/[0.07]">
                        <div className="min-w-0 flex-1">
                            {!a || !b ? (
                                <p className="text-[13px] text-muted-foreground">{t("orders.datePicker.pickStart")}</p>
                            ) : choosingEnd && !shown.preview ? (
                                <p className="text-[13px] text-muted-foreground">{t("orders.datePicker.pickEnd")}</p>
                            ) : (
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="text-[13px] font-medium text-muted-foreground">{t("orders.datePicker.days", { count: daySpan(a, b) })}</span>
                                    {wide && rangeOrders !== null && (
                                        <span className="rounded-full bg-neutral-900 px-2.5 py-[3px] text-[13px] font-semibold text-white dark:bg-[var(--nav-accent)] dark:text-[var(--nav-accent-fg)]">
                                            {t("orders.datePicker.orders", { count: rangeOrders })}
                                        </span>
                                    )}
                                </div>
                            )}
                            {wide && (countsFailed ? (
                                <p className="mt-1 text-[11.5px] font-medium text-red-600 dark:text-red-400">{t("orders.datePicker.countsFailed")}</p>
                            ) : (
                                <p className="mt-1 flex items-center gap-[5px] text-[11.5px] text-muted-foreground">
                                    <i aria-hidden className="h-[3px] w-1 rounded-full bg-[var(--nav-accent-deep)] opacity-50 dark:bg-[var(--nav-accent)]" />
                                    <i aria-hidden className="h-[3px] w-2.5 rounded-full bg-[var(--nav-accent-deep)] opacity-75 dark:bg-[var(--nav-accent)]" />
                                    <i aria-hidden className="h-[3px] w-[18px] rounded-full bg-[var(--nav-accent-deep)] dark:bg-[var(--nav-accent)]" />
                                    <span>{t("orders.datePicker.legend")}</span>
                                </p>
                            ))}
                        </div>
                        {allowAll && <button
                            type="button"
                            onClick={() => onDateChange(undefined, undefined, undefined)}
                            className="rounded-xl border border-black/[0.08] px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-black/[0.03] hover:text-foreground active:scale-[0.97] dark:border-white/10 dark:hover:bg-white/[0.05]"
                        >
                            {t("orders.dateLabel.all")}
                        </button>}
                        <button
                            type="button"
                            disabled={!from}
                            onClick={() => from && apply([from, to ?? from])}
                            className="rounded-xl bg-[var(--nav-accent)] px-6 py-2.5 text-sm font-semibold text-[var(--nav-accent-fg)] shadow-[inset_0_0_0_1px_rgba(90,100,0,0.28)] transition-[filter,transform] hover:brightness-[0.97] active:scale-[0.97] disabled:opacity-40 dark:shadow-none"
                        >
                            {t("orders.datePicker.apply")}
                        </button>
                    </div>
                </div>
            </section>

            {tip && (
                <div
                    className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-[9px] bg-neutral-900 px-2.5 py-1.5 text-[12.5px] font-medium text-white shadow-lg dark:bg-[var(--nav-accent)] dark:text-[var(--nav-accent-fg)]"
                    style={{ left: tip.x, top: tip.y }}
                >
                    {weekdayOf(tip.day)} {dayNumbers(tip.day)}
                    {counts && tip.day >= countsFrom && (
                        <>
                            {" · "}
                            <b className="font-semibold">
                                {tip.day > today && !(tip.day <= countsTo && (counts[tip.day] ?? 0) > 0)
                                    ? t("orders.datePicker.notYet")
                                    : t("orders.datePicker.orders", { count: counts[tip.day] ?? 0 })}
                            </b>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
