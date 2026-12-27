"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { addDays, baghdadDate, formatIraqiPhoneDisplay } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { toast } from "@/hooks/use-toast";
import { PERMISSIONS } from "@/lib/permissions";
import {
    isTakenError,
    useBookableServices,
    useBookings,
    useBookingSettings,
    useBookingStaff,
    useSetBookingStatus,
    type BookingRow,
    type BookingStatus,
} from "@/hooks/use-bookings";
import { bookedCounts, bookingLength, bookingStart, rowsOn, stripDays } from "@/lib/bookings/view";
import { cn, formatIQD } from "@/lib/utils";
import { BookingDialog } from "./booking-dialog";
import { StaffCard } from "./staff-card";
import { CARD, PRIMARY_BTN, QUIET_BTN, TimeText, dayMonth, dayName } from "./bookings-ui";

const DAYS = 7;

const STATUS_TONE: Record<BookingStatus, string> = {
    booked: "bg-[#EFFF00] max-md:bg-[#ffd29a] text-[#121212]",
    done: "bg-[var(--card-border)] text-foreground",
    cancelled: "bg-[var(--card-border)] text-muted line-through",
    no_show: "bg-[#E5243B]/10 text-[#E5243B] dark:text-red-400",
};

/**
 * Bookings (T10): a week of days, the chosen day's appointments with done /
 * didn't come / cancel / move, a booking added for a call or a walk-in, and
 * who can be booked. Times are Baghdad wall time, like the storefront's.
 */
export function BookingsPage() {
    const { t, language } = useLanguage();
    const { can } = usePermission();
    const canAdd = can(PERMISSIONS.CREATE_ORDERS);
    const canEdit = can(PERMISSIONS.EDIT_ORDERS);

    const [today] = useState(() => baghdadDate(Date.now()));
    const [from, setFrom] = useState(today);
    const [day, setDay] = useState(today);
    // null: closed; "new": adding; a row: moving it.
    const [dialog, setDialog] = useState<BookingRow | "new" | null>(null);

    const bookings = useBookings(from, DAYS);
    const staff = useBookingStaff();
    const services = useBookableServices();
    const settings = useBookingSettings();
    const setStatus = useSetBookingStatus();

    const rows = useMemo(() => bookings.data ?? [], [bookings.data]);
    const days = stripDays(from, DAYS);
    const counts = useMemo(() => bookedCounts(rows), [rows]);
    const shown = rowsOn(rows, day);
    const staffName = (id: string | null) => (id ? staff.data?.find((s) => s.id === id)?.name : null) ?? t("bookings.shop");

    const shiftWeek = (by: number) => {
        const next = addDays(from, by);
        setFrom(next);
        setDay(next);
    };

    const changeStatus = async (row: BookingRow, status: BookingStatus) => {
        try {
            await setStatus.mutateAsync({ id: row.id, status });
        } catch (err) {
            if (isTakenError(err)) toast({ title: t("bookings.taken"), description: t("bookings.takenBody"), variant: "error" });
            else toast({ title: t("bookings.saveFailed"), variant: "error" });
        }
    };

    const notLive = settings.isSuccess && settings.data === null;
    const noServices = services.isSuccess && services.data.length === 0;

    return (
        <div className="min-h-screen p-6 max-md:px-4 max-md:pt-1 md:p-8" data-testid="bookings-page">
            <div className="mx-auto flex max-w-[1280px] flex-col gap-5">
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground max-md:hidden">{t("bookings.title")}</h1>
                        <p className="mt-0.5 text-left text-sm text-muted" dir="auto">
                            {t("bookings.subtitle")}
                        </p>
                    </div>
                    {canAdd && (
                        <button
                            type="button"
                            onClick={() => setDialog("new")}
                            disabled={!services.data?.length}
                            data-testid="bookings-add"
                            className={PRIMARY_BTN}
                        >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            {t("bookings.add")}
                        </button>
                    )}
                </header>

                {(notLive || noServices) && (
                    <div role="status" className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-5`} data-testid="bookings-setup">
                        <div className="flex flex-col gap-1">
                            {notLive && (
                                <p className="text-left text-sm font-semibold text-foreground" dir="auto">
                                    {t("bookings.notLive")}
                                </p>
                            )}
                            {noServices && (
                                <p className="text-left text-sm text-muted" dir="auto">
                                    {t("bookings.noServices")}
                                </p>
                            )}
                        </div>
                        {notLive && (
                            <Link href="/store/edit?screen=booking" className={QUIET_BTN}>
                                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                                {t("bookings.setHours")}
                            </Link>
                        )}
                    </div>
                )}

                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
                    <section className={`${CARD} flex min-w-0 flex-col gap-4 p-5`}>
                        <div className="flex items-center gap-2">
                            <button type="button" onClick={() => shiftWeek(-DAYS)} aria-label={t("bookings.prevWeek")} className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[var(--card-border)] text-foreground">
                                <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                            </button>
                            <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto" role="tablist">
                                {days.map((d) => {
                                    const on = d === day;
                                    const n = counts.get(d) ?? 0;
                                    return (
                                        <button
                                            key={d}
                                            type="button"
                                            role="tab"
                                            aria-selected={on}
                                            onClick={() => setDay(d)}
                                            data-testid={`bookings-day-${d}`}
                                            className={cn(
                                                "flex min-w-[88px] flex-1 flex-col items-center gap-0.5 rounded-2xl border px-2 py-2 text-sm",
                                                on
                                                    ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-primary dark:bg-primary dark:text-primary-foreground"
                                                    : "border-[var(--card-border)] text-foreground",
                                            )}
                                        >
                                            <span className="font-semibold" dir="auto">
                                                {dayName(d, today, language, t)}
                                            </span>
                                            <span className="text-xs tabular-nums opacity-70">{dayMonth(d)}</span>
                                            <span className={cn("text-[11px] font-semibold", n === 0 && "opacity-40 dark:opacity-60")} dir="auto">
                                                {t("bookings.dayCount", { count: n })}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            <button type="button" onClick={() => shiftWeek(DAYS)} aria-label={t("bookings.nextWeek")} className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[var(--card-border)] text-foreground">
                                <ChevronRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                            </button>
                        </div>
                        {from !== today && (
                            <button type="button" onClick={() => { setFrom(today); setDay(today); }} className="self-start text-sm font-semibold text-foreground underline underline-offset-4">
                                {t("bookings.backToToday")}
                            </button>
                        )}

                        {bookings.isError ? (
                            <p className="text-sm text-muted">{t("bookings.loadFailed")}</p>
                        ) : bookings.isPending ? (
                            <div className="h-40 animate-pulse rounded-2xl bg-[var(--card-border)]/40" aria-busy="true" />
                        ) : shown.length === 0 ? (
                            <p className="rounded-2xl border border-dashed border-[var(--card-border)] px-4 py-10 text-center text-sm text-muted" dir="auto">
                                {t("bookings.empty")}
                            </p>
                        ) : (
                            <ul className="flex flex-col divide-y divide-[var(--card-border)]" data-testid="bookings-list">
                                {shown.map((row) => {
                                    const start = bookingStart(row);
                                    const open = row.status === "booked";
                                    return (
                                        <li key={row.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start" data-testid="booking-row">
                                            <div className="w-32 shrink-0">
                                                <TimeText start={start} t={t} className="text-base font-bold text-foreground" />
                                                <p className="text-xs text-muted">{t("bookings.minutes", { n: bookingLength(row) })}</p>
                                            </div>
                                            <div className={cn("min-w-0 flex-1", !open && "opacity-70 dark:opacity-90")}>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-left text-sm font-semibold text-foreground" dir="auto">
                                                        {row.customer_name}
                                                    </span>
                                                    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_TONE[row.status])}>
                                                        {t(`bookings.status.${row.status}`)}
                                                    </span>
                                                </div>
                                                <a href={`tel:${row.phone}`} dir="ltr" className="text-sm tabular-nums text-foreground underline-offset-4 hover:underline">
                                                    {formatIraqiPhoneDisplay(row.phone)}
                                                </a>
                                                <p className="text-left text-sm text-muted" dir="auto">
                                                    {row.items.map((i) => i.name).join(language === "ar" ? "، " : ", ")}
                                                </p>
                                                <p className="text-left text-xs text-muted" dir="auto">
                                                    {staffName(row.staff_id)} · {formatIQD(row.total, language)} · {t("bookings.payAtShop")} ·{" "}
                                                    {t(`bookings.via.${row.created_via}`)}
                                                </p>
                                                {row.notes && (
                                                    <p className="mt-1 text-left text-xs text-foreground" dir="auto">
                                                        {row.notes}
                                                    </p>
                                                )}
                                            </div>
                                            {canEdit && (
                                                <div className="flex flex-wrap gap-2 sm:justify-end">
                                                    {open ? (
                                                        <>
                                                            <RowButton onClick={() => changeStatus(row, "done")} testId="booking-done">{t("bookings.action.done")}</RowButton>
                                                            <RowButton onClick={() => changeStatus(row, "no_show")}>{t("bookings.action.noShow")}</RowButton>
                                                            <RowButton onClick={() => setDialog(row)}>{t("bookings.action.move")}</RowButton>
                                                            <RowButton onClick={() => changeStatus(row, "cancelled")}>{t("bookings.action.cancel")}</RowButton>
                                                        </>
                                                    ) : (
                                                        <RowButton onClick={() => changeStatus(row, "booked")}>{t("bookings.action.reopen")}</RowButton>
                                                    )}
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>

                    <StaffCard staff={staff.data ?? []} services={services.data ?? []} canEdit={canEdit} />
                </div>
            </div>

            {dialog && (
                <BookingDialog
                    booking={dialog === "new" ? null : dialog}
                    date={day}
                    services={services.data ?? []}
                    staff={staff.data ?? []}
                    settings={settings.data ?? null}
                    onClose={() => setDialog(null)}
                />
            )}
        </div>
    );
}

function RowButton({ onClick, children, testId }: { onClick: () => void; children: React.ReactNode; testId?: string }) {
    return (
        <button
            type="button"
            onClick={onClick}
            data-testid={testId}
            className="h-10 rounded-xl border border-[var(--card-border)] px-3 text-sm font-semibold text-foreground hover:bg-[var(--card-border)]/40"
        >
            {children}
        </button>
    );
}
