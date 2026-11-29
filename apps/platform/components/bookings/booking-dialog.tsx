"use client";

import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { baghdadDate, clockToMinutes, minutesToClock, normalizeIraqiMobile, slotInstant, type BookingSettings } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import {
    isTakenError,
    useAddBooking,
    useBookings,
    useMoveBooking,
    type BookableService,
    type BookingRow,
    type StaffMember,
} from "@/hooks/use-bookings";
import { bookingDay, bookingLength, bookingStart, busyFrom, freeStarts, itemsFor, takerFor } from "@/lib/bookings/view";
import { cn, formatIQD } from "@/lib/utils";
import { Chip, FIELD, PRIMARY_BTN, QUIET_BTN, TimeText } from "./bookings-ui";

interface Props {
    /** null: a new booking (a call or a walk-in); a row: move it. */
    booking: BookingRow | null;
    /** The day the page shows, where a new booking starts. */
    date: string;
    services: BookableService[];
    staff: StaffMember[];
    settings: BookingSettings | null;
    onClose: () => void;
}

type Errors = Partial<Record<"name" | "phone" | "services" | "time", string>>;

/** Add a booking for someone who calls or walks in, or move one to a new day, time or person. */
export function BookingDialog({ booking, date: initialDate, services, staff, settings, onClose }: Props) {
    const { t, language } = useLanguage();
    const add = useAddBooking();
    const move = useMoveBooking();
    const active = useMemo(() => staff.filter((s) => s.active), [staff]);

    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [notes, setNotes] = useState("");
    const [serviceIds, setServiceIds] = useState<string[]>(() => booking?.items.map((i) => i.product_id) ?? []);
    const [choice, setChoice] = useState<string>(() => booking?.staff_id ?? "any");
    const [date, setDate] = useState(() => (booking ? bookingDay(booking) : initialDate));
    const [time, setTime] = useState(() => (booking ? minutesToClock(bookingStart(booking)) : ""));
    const [errors, setErrors] = useState<Errors>({});
    // When the dialog opened: past times are not offered.
    const [nowMs] = useState(() => Date.now());

    const minutes = booking
        ? bookingLength(booking)
        : itemsFor(services, serviceIds).reduce((sum, s) => sum + s.minutes, 0);
    const price = itemsFor(services, serviceIds).reduce((sum, s) => sum + s.price, 0);
    // That day's bookings, whichever week the page shows.
    const day = useBookings(date, 1);
    const busy = useMemo(() => busyFrom(day.data ?? [], booking?.id ?? null), [day.data, booking]);
    const free = useMemo(
        () =>
            settings && minutes > 0
                ? freeStarts({ settings, staff: active, serviceIds, minutes, choice, busy, date, nowMs })
                : [],
        [settings, active, serviceIds, minutes, choice, busy, date, nowMs],
    );
    const pending = add.isPending || move.isPending;

    const toggleService = (id: string) => setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    // Someone who can't do every chosen service is greyed out.
    const canDo = (s: StaffMember) => s.service_ids.length === 0 || serviceIds.every((id) => s.service_ids.includes(id));

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const start = clockToMinutes(time);
        const local = normalizeIraqiMobile(phone);
        const next: Errors = {};
        if (!booking) {
            if (!name.trim()) next.name = t("bookings.dialog.nameMissing");
            if (!local) next.phone = t("bookings.dialog.phoneBad");
            if (serviceIds.length === 0) next.services = t("bookings.dialog.servicesMissing");
        }
        if (start === null) next.time = t("bookings.dialog.timeMissing");
        setErrors(next);
        if (Object.keys(next).length > 0 || start === null) return;

        const startsAt = slotInstant(date, start);
        const staffId = takerFor(active, serviceIds, choice, busy, startsAt, minutes);
        try {
            if (booking) {
                await move.mutateAsync({ id: booking.id, startsAt, minutes, staffId });
            } else if (local) {
                await add.mutateAsync({ customerName: name, phone: local, startsAt, items: itemsFor(services, serviceIds), staffId, notes });
            }
            toast({ title: t("bookings.saved"), variant: "success" });
            onClose();
        } catch (err) {
            if (isTakenError(err)) toast({ title: t("bookings.taken"), description: t("bookings.takenBody"), variant: "error" });
            else toast({ title: t("bookings.saveFailed"), variant: "error" });
        }
    };

    const fieldError = (key: keyof Errors) =>
        errors[key] && (
            <span className="text-left text-xs text-red-600" dir="auto">
                {errors[key]}
            </span>
        );

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="md:max-w-lg" data-testid="booking-dialog">
                <form onSubmit={submit} className="flex flex-col gap-4">
                    <DialogHeader>
                        <DialogTitle>{booking ? t("bookings.dialog.moveTitle") : t("bookings.dialog.addTitle")}</DialogTitle>
                        <DialogDescription className="text-left" dir="auto">
                            {booking ? t("bookings.dialog.moveBody") : t("bookings.dialog.addBody")}
                        </DialogDescription>
                    </DialogHeader>

                    {!booking && (
                        <>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <label className="flex flex-col gap-1.5">
                                    <span className="text-sm font-semibold text-foreground">{t("bookings.dialog.name")}</span>
                                    <input
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        maxLength={200}
                                        dir="auto"
                                        data-testid="booking-dialog-name"
                                        className={cn(FIELD, errors.name && "border-red-500")}
                                    />
                                    {fieldError("name")}
                                </label>
                                <label className="flex flex-col gap-1.5">
                                    <span className="text-sm font-semibold text-foreground">{t("bookings.dialog.phone")}</span>
                                    <input
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        inputMode="tel"
                                        dir="ltr"
                                        placeholder="07XX XXX XXXX"
                                        data-testid="booking-dialog-phone"
                                        className={cn(FIELD, "tabular-nums", errors.phone && "border-red-500")}
                                    />
                                    {fieldError("phone")}
                                </label>
                            </div>

                            <fieldset className="flex flex-col gap-2">
                                <legend className="mb-1.5 text-sm font-semibold text-foreground">{t("bookings.dialog.services")}</legend>
                                <div className="flex flex-wrap gap-2">
                                    {services.map((s) => (
                                        <Chip key={s.id} on={serviceIds.includes(s.id)} onClick={() => toggleService(s.id)} testId={`booking-dialog-service-${s.id}`}>
                                            <span dir="auto">{s.name}</span>
                                            <span className="text-xs font-medium opacity-70">{t("bookings.minutes", { n: s.minutes })}</span>
                                        </Chip>
                                    ))}
                                </div>
                                {serviceIds.length > 0 && (
                                    <p className="text-left text-xs text-muted" dir="auto">
                                        {t("bookings.dialog.total", { minutes, price: formatIQD(price, language) })}
                                    </p>
                                )}
                                {fieldError("services")}
                            </fieldset>
                        </>
                    )}

                    {active.length > 0 && (
                        <fieldset className="flex flex-col gap-2">
                            <legend className="mb-1.5 text-sm font-semibold text-foreground">{t("bookings.dialog.who")}</legend>
                            <div className="flex flex-wrap gap-2">
                                <Chip on={choice === "any"} onClick={() => setChoice("any")}>
                                    {t("bookings.anyone")}
                                </Chip>
                                {active.map((s) => (
                                    <Chip key={s.id} on={choice === s.id} disabled={!canDo(s)} onClick={() => setChoice(s.id)}>
                                        <span dir="auto">{s.name}</span>
                                    </Chip>
                                ))}
                            </div>
                        </fieldset>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="flex flex-col gap-1.5">
                            <span className="text-sm font-semibold text-foreground">{t("bookings.dialog.day")}</span>
                            <input
                                type="date"
                                value={date}
                                min={baghdadDate(nowMs)}
                                onChange={(e) => e.target.value && setDate(e.target.value)}
                                data-testid="booking-dialog-day"
                                className={cn(FIELD, "tabular-nums")}
                            />
                        </label>
                        <label className="flex flex-col gap-1.5">
                            <span className="text-sm font-semibold text-foreground">{t("bookings.dialog.time")}</span>
                            <input
                                type="time"
                                step={300}
                                value={time}
                                onChange={(e) => setTime(e.target.value)}
                                data-testid="booking-dialog-time"
                                className={cn(FIELD, "tabular-nums", errors.time && "border-red-500")}
                            />
                            {fieldError("time")}
                        </label>
                    </div>

                    {settings && minutes > 0 && (
                        <div className="flex flex-col gap-2">
                            <span className="text-sm font-semibold text-foreground">{t("bookings.dialog.freeTimes")}</span>
                            {free.length === 0 ? (
                                <p className="text-left text-xs text-muted" dir="auto">
                                    {t("bookings.dialog.noFree")}
                                </p>
                            ) : (
                                <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
                                    {free.map((f) => (
                                        <Chip key={f.start} on={time === minutesToClock(f.start)} onClick={() => setTime(minutesToClock(f.start))}>
                                            <TimeText start={f.start} t={t} />
                                        </Chip>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {!booking && (
                        <label className="flex flex-col gap-1.5">
                            <span className="text-sm font-semibold text-foreground">{t("bookings.dialog.notes")}</span>
                            <textarea
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                maxLength={500}
                                rows={2}
                                dir="auto"
                                className={cn(FIELD, "h-auto py-3")}
                            />
                        </label>
                    )}

                    <DialogFooter className="gap-2">
                        <button type="button" onClick={onClose} className={QUIET_BTN}>
                            {t("bookings.dialog.close")}
                        </button>
                        <button type="submit" disabled={pending} data-testid="booking-dialog-save" className={PRIMARY_BTN}>
                            {t("bookings.dialog.save")}
                        </button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
