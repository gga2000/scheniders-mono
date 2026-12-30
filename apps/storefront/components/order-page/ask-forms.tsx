"use client";

import { useState, type FormEvent } from "react";
import {
  PROBLEM_KINDS,
  SHOPPER_CANCEL_CODES,
  type ProblemKind,
  type ShopperCancelCode,
} from "@scheniders/shared/order-page";
import type { NotHomeDetails } from "@scheniders/shared/order-page-schemas";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { readingTextClass } from "@scheniders/sections/helpers/reading";
import { SOFT_FIELD, SOFT_LABEL } from "@scheniders/sections/helpers/soft-commerce";
import { cn } from "@scheniders/sections/helpers/utils";
import type { FormProps } from "./contact-forms";
import { Choices, SubmitRow } from "./parts";
import { CANCEL_LABEL, PROBLEM_LABEL, S } from "./strings";

export function CancelForm({ order, locale, t, busy, error, submit, onKeep }: FormProps & { onKeep: () => void }) {
  const [reason, setReason] = useState<ShopperCancelCode | null>(null);
  const ask = order.can.cancel === "ask";
  return (
    <div className="space-y-4">
      <p className={cn("font-bk-body text-[15px]", readingTextClass(locale))}>{t(ask ? S.cancelAskBody : S.cancelBody)}</p>
      <Choices label={t(S.why)} locale={locale} value={reason} onPick={setReason} options={SHOPPER_CANCEL_CODES.map((c) => ({ value: c, label: resolveI18n(CANCEL_LABEL[c], locale) }))} />
      <SubmitRow label={t(ask ? S.cancelAsk : S.cancelNow)} busy={busy} disabled={reason === null} error={error} locale={locale} onClick={() => reason && submit({ action: "cancel", reason })} />
      <button type="button" onClick={onKeep} className="block min-h-12 w-full font-bk-body text-[15px] font-bold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus">
        {t(S.keep)}
      </button>
    </div>
  );
}

/** The next days a driver could come, as Baghdad counts them. */
function nextDays(locale: LocaleCode, now: number): { value: string; label: string; note: string }[] {
  const tag = locale === "en" ? "en" : "ar-u-nu-latn";
  const weekday = new Intl.DateTimeFormat(tag, { weekday: "long", timeZone: "UTC" });
  const date = new Intl.DateTimeFormat(tag, { day: "numeric", month: "numeric", timeZone: "UTC" });
  return Array.from({ length: 6 }, (_, i) => {
    const day = new Date(now + (3 + (i + 1) * 24) * 60 * 60 * 1000);
    const tomorrow = i === 0 ? (locale === "en" ? "Tomorrow" : "باجر") : null;
    return { value: day.toISOString().slice(0, 10), label: tomorrow ?? weekday.format(day), note: date.format(day) };
  });
}

export function NotHomeForm({ choice, locale, t, busy, error, submit }: FormProps & { choice: NotHomeDetails["choice"] }) {
  const [day, setDay] = useState<string | null>(null);
  const [days] = useState(() => nextDays(locale, Date.now()));
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const side = readingTextClass(locale);
  const details = (): NotHomeDetails | null => {
    if (choice === "other_day") return day ? { choice, day } : null;
    if (choice === "other_person") return name.trim().length >= 2 && phone.trim() ? { choice, name: name.trim(), phone } : null;
    return note.trim().length >= 2 ? { choice, note: note.trim() } : null;
  };
  const ready = details() !== null;
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const d = details();
    if (d) submit({ action: "not_home", details: d });
  };
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {choice === "other_day" ? <Choices label={t(S.pickDay)} locale={locale} value={day} onPick={setDay} options={days} /> : null}
      {choice === "other_person" ? (
        <>
          <label className="block">
            <span className={cn(SOFT_LABEL, side)}>{t(S.personName)}</span>
            <input maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={cn(SOFT_FIELD, side)} />
          </label>
          <label className="block">
            <span className={cn(SOFT_LABEL, side)}>{t(S.phone)}</span>
            <input type="tel" inputMode="tel" dir="ltr" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={error === "phone" || undefined} className={cn(SOFT_FIELD, "tabular-nums")} />
          </label>
        </>
      ) : null}
      {choice === "driver_note" ? (
        <textarea rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t(S.notePlaceholder)} aria-label={t(S.driverNote)} className={cn(SOFT_FIELD, side)} />
      ) : null}
      <p className={cn("font-bk-body text-[13px] text-bk-ink-soft", side)}>{t(S.dayNote)}</p>
      <SubmitRow label={t(S.send)} busy={busy} disabled={!ready} error={error} locale={locale} />
    </form>
  );
}

export function ProblemForm({ locale, t, busy, error, submit }: FormProps) {
  const [problem, setProblem] = useState<ProblemKind | null>(null);
  const [note, setNote] = useState("");
  return (
    <div className="space-y-4">
      <Choices label={t(S.whatWrong)} locale={locale} value={problem} onPick={setProblem} options={PROBLEM_KINDS.map((p) => ({ value: p, label: resolveI18n(PROBLEM_LABEL[p], locale) }))} />
      <textarea rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t(S.tellMore)} aria-label={t(S.tellMore)} className={cn(SOFT_FIELD, readingTextClass(locale))} />
      <SubmitRow
        label={t(S.send)}
        busy={busy}
        disabled={problem === null}
        error={error}
        locale={locale}
        onClick={() => problem && submit({ action: "problem", details: { problem, ...(note.trim() ? { note: note.trim() } : {}) } })}
      />
    </div>
  );
}
