"use client";

import { useState } from "react";
import { Plus, UserRound } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { Switch } from "@scheniders/ui/switch";
import { CONTACT_WEEKDAY_NAMES, staffHoursFromDays, staffWorkDays, type BookingWeekday } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useSaveStaff, type BookableService, type StaffMember } from "@/hooks/use-bookings";
import { cn } from "@/lib/utils";
import { CARD, Chip, FIELD, PRIMARY_BTN, QUIET_BTN } from "./bookings-ui";

/** The Iraqi week, Saturday first. */
const WEEK: BookingWeekday[] = ["sat", "sun", "mon", "tue", "wed", "thu", "fri"];

interface Props {
    staff: StaffMember[];
    services: BookableService[];
    canEdit: boolean;
}

/** Who can be booked: add, rename, the services they do, their days and on or off. */
export function StaffCard({ staff, services, canEdit }: Props) {
    const { t, language } = useLanguage();
    // null: closed; "new": adding; a person: editing them.
    const [editing, setEditing] = useState<StaffMember | "new" | null>(null);

    const servicesLine = (s: StaffMember) =>
        s.service_ids.length === 0 ? t("bookings.staff.allServices") : t("bookings.staff.servicesCount", { count: s.service_ids.length });
    const daysLine = (s: StaffMember) => {
        const days = staffWorkDays(s.hours);
        return days.length === 7 ? t("bookings.staff.everyDay") : WEEK.filter((d) => days.includes(d)).map((d) => CONTACT_WEEKDAY_NAMES[d][language]).join(language === "ar" ? "، " : ", ");
    };

    return (
        <section className={`${CARD} flex flex-col gap-4 p-5`} data-testid="booking-staff">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold text-foreground">{t("bookings.staff.title")}</h2>
                    <p className="text-left text-sm text-muted" dir="auto">
                        {t("bookings.staff.subtitle")}
                    </p>
                </div>
                {canEdit && (
                    <button type="button" onClick={() => setEditing("new")} className={QUIET_BTN} data-testid="booking-staff-add">
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {t("bookings.staff.add")}
                    </button>
                )}
            </div>
            {staff.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[var(--card-border)] px-4 py-6 text-center text-sm text-muted" dir="auto">
                    {t("bookings.staff.empty")}
                </p>
            ) : (
                <ul className="flex flex-col divide-y divide-[var(--card-border)]">
                    {staff.map((s) => (
                        <li key={s.id} className={cn("flex items-center gap-3 py-3", !s.active && "opacity-60")}>
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FBE38E] text-[#1E1E1E]" aria-hidden="true">
                                <UserRound className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-left text-sm font-semibold text-foreground" dir="auto">
                                    {s.name}
                                </p>
                                <p className="truncate text-left text-xs text-muted" dir="auto">
                                    {s.active ? `${servicesLine(s)} · ${daysLine(s)}` : t("bookings.staff.off")}
                                </p>
                            </div>
                            {canEdit && (
                                <button type="button" onClick={() => setEditing(s)} className="h-10 rounded-xl px-3 text-sm font-semibold text-foreground hover:bg-[var(--card-border)]/40">
                                    {t("bookings.staff.edit")}
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {editing && (
                <StaffDialog
                    person={editing === "new" ? null : editing}
                    services={services}
                    nextOrder={staff.reduce((max, s) => Math.max(max, s.display_order), 0) + 1}
                    onClose={() => setEditing(null)}
                />
            )}
        </section>
    );
}

function StaffDialog({
    person,
    services,
    nextOrder,
    onClose,
}: {
    person: StaffMember | null;
    services: BookableService[];
    nextOrder: number;
    onClose: () => void;
}) {
    const { t, language } = useLanguage();
    const save = useSaveStaff();
    const [name, setName] = useState(person?.name ?? "");
    const [serviceIds, setServiceIds] = useState<string[]>(person?.service_ids ?? []);
    const [days, setDays] = useState<BookingWeekday[]>(() => staffWorkDays(person?.hours));
    const [active, setActive] = useState(person?.active ?? true);
    const [error, setError] = useState<"name" | "days" | null>(null);

    const toggle = <V,>(list: V[], v: V) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return setError("name");
        if (days.length === 0) return setError("days");
        setError(null);
        try {
            await save.mutateAsync({
                input: { id: person?.id ?? null, name, service_ids: serviceIds, hours: staffHoursFromDays(days), active },
                order: nextOrder,
            });
            toast({ title: t("bookings.saved"), variant: "success" });
            onClose();
        } catch {
            toast({ title: t("bookings.saveFailed"), variant: "error" });
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="md:max-w-lg" data-testid="booking-staff-dialog">
                <form onSubmit={submit} className="flex flex-col gap-4">
                    <DialogHeader>
                        <DialogTitle>{person ? t("bookings.staff.dialogEdit", { name: person.name }) : t("bookings.staff.dialogAdd")}</DialogTitle>
                        <DialogDescription className="text-left" dir="auto">
                            {t("bookings.staff.subtitle")}
                        </DialogDescription>
                    </DialogHeader>

                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold text-foreground">{t("bookings.staff.name")}</span>
                        <input
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            maxLength={80}
                            dir="auto"
                            data-testid="booking-staff-name"
                            className={cn(FIELD, error === "name" && "border-red-500")}
                        />
                        {error === "name" && (
                            <span className="text-left text-xs text-red-600" dir="auto">
                                {t("bookings.dialog.nameMissing")}
                            </span>
                        )}
                    </label>

                    {services.length > 0 && (
                        <fieldset className="flex flex-col gap-2">
                            <legend className="mb-1.5 text-sm font-semibold text-foreground">{t("bookings.staff.services")}</legend>
                            <p className="-mt-1 text-left text-xs text-muted" dir="auto">
                                {t("bookings.staff.servicesHint")}
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {services.map((s) => (
                                    <Chip key={s.id} on={serviceIds.includes(s.id)} onClick={() => setServiceIds((ids) => toggle(ids, s.id))}>
                                        <span dir="auto">{s.name}</span>
                                    </Chip>
                                ))}
                            </div>
                        </fieldset>
                    )}

                    <fieldset className="flex flex-col gap-2">
                        <legend className="mb-1.5 text-sm font-semibold text-foreground">{t("bookings.staff.days")}</legend>
                        <p className="-mt-1 text-left text-xs text-muted" dir="auto">
                            {t("bookings.staff.daysHint")}
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {WEEK.map((d) => (
                                <Chip key={d} on={days.includes(d)} onClick={() => setDays((list) => toggle(list, d))} testId={`booking-staff-day-${d}`}>
                                    {CONTACT_WEEKDAY_NAMES[d][language]}
                                </Chip>
                            ))}
                        </div>
                        {error === "days" && (
                            <span className="text-left text-xs text-red-600" dir="auto">
                                {t("bookings.staff.daysMissing")}
                            </span>
                        )}
                    </fieldset>

                    <label className="flex items-center justify-between gap-3">
                        <span className="min-w-0 text-left text-sm text-foreground" dir="auto">
                            {t("bookings.staff.active")}
                            <span className="mt-0.5 block text-xs text-muted">{t("bookings.staff.activeHint")}</span>
                        </span>
                        <Switch checked={active} onCheckedChange={setActive} />
                    </label>

                    <DialogFooter className="gap-2">
                        <button type="button" onClick={onClose} className={QUIET_BTN}>
                            {t("bookings.dialog.close")}
                        </button>
                        <button type="submit" disabled={save.isPending} data-testid="booking-staff-save" className={PRIMARY_BTN}>
                            {t("bookings.dialog.save")}
                        </button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
