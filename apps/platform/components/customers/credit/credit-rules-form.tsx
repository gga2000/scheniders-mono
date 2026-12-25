"use client";

import { useState, type FormEvent } from "react";
import { useSaveCreditRules } from "@/hooks/use-customer-credit";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";

const FIELD = "h-10 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-sm font-bold tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-[#6a2a35]/30";
/** What the database takes (customer_credit_rules). */
const LIMITS = { staffMax: { min: 0, max: 1_000_000 }, days: { min: 1, max: 365 } };

const digits = (value: string, length: number) => value.replace(/\D/g, "").slice(0, length);
const within = (value: string, { min, max }: { min: number; max: number }) => value !== "" && Number(value) >= min && Number(value) <= max;

/** The most a staff member may leave on one number, and how long it waits. */
export function CreditRulesForm({ staffMax, days }: { staffMax: number; days: number }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const save = useSaveCreditRules();
    const [form, setForm] = useState({ staffMax: String(staffMax), days: String(days) });
    const changed = Number(form.staffMax) !== staffMax || Number(form.days) !== days;
    const ok = within(form.staffMax, LIMITS.staffMax) && within(form.days, LIMITS.days);

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (!changed || !ok) return;
        save.mutate(
            { staffMax: Number(form.staffMax), days: Number(form.days) },
            { onSuccess: () => toast.success(t("credit.book.saved")), onError: () => toast.error(t("credit.book.saveFailed")) },
        );
    };

    return (
        <form onSubmit={submit} className="shrink-0 rounded-2xl border border-[var(--card-border)] p-4">
            <h3 dir={dir} className="text-left text-[13px] font-bold text-foreground">{t("credit.book.rules")}</h3>
            <div className="mt-3 flex flex-col gap-2.5">
                <label className="flex items-center justify-between gap-4 text-[13px] text-foreground">
                    <bdi dir={dir}>{t("credit.book.staffMax")}</bdi>
                    <span className="flex shrink-0 items-center gap-2">
                        <input inputMode="numeric" dir="ltr" value={form.staffMax && Number(form.staffMax).toLocaleString("en-US")} onChange={(e) => setForm({ ...form, staffMax: digits(e.target.value, 7) })} className={`${FIELD} w-28 text-right`} />
                        <span className="w-10 text-left text-xs text-muted">{t("common.iqd")}</span>
                    </span>
                </label>
                <label className="flex items-center justify-between gap-4 text-[13px] text-foreground">
                    <bdi dir={dir}>{t("credit.book.days")}</bdi>
                    <span className="flex shrink-0 items-center gap-2">
                        <input inputMode="numeric" dir="ltr" value={form.days} onChange={(e) => setForm({ ...form, days: digits(e.target.value, 3) })} className={`${FIELD} w-28 text-right`} />
                        <span className="w-10 text-left text-xs text-muted">{t("credit.book.day", { count: Number(form.days) })}</span>
                    </span>
                </label>
            </div>
            <div className="mt-3 flex min-h-10 items-center justify-between gap-3">
                <p dir={dir} className="text-left text-xs leading-relaxed text-muted">{t("credit.book.rulesHint")}</p>
                {changed && (
                    <button type="submit" disabled={!ok || save.isPending} className="h-10 shrink-0 rounded-xl bg-foreground px-4 text-[13px] font-bold text-background transition-opacity hover:opacity-90 disabled:opacity-50">
                        {t("credit.book.save")}
                    </button>
                )}
            </div>
        </form>
    );
}
