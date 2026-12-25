"use client";

import { useState, type FormEvent } from "react";
import { IRAQ_GOVERNORATES, governorateLabel, type LocaleCode } from "@scheniders/shared";
import { SOFT_FIELD, SOFT_LABEL } from "@scheniders/sections/helpers/soft-commerce";
import { readingTextClass } from "@scheniders/sections/helpers/reading";
import { cn } from "@scheniders/sections/helpers/utils";
import type { OrderPageAction } from "@/lib/order-page-actions";
import type { OrderPageError, OrderPageOrder } from "@/lib/order-page-view";
import { SubmitRow, type Say } from "./parts";
import { S } from "./strings";

export interface FormProps {
  order: OrderPageOrder;
  locale: LocaleCode;
  t: Say;
  busy: boolean;
  error: OrderPageError | null;
  submit: (action: OrderPageAction) => void;
}

export function AddressForm({ order, locale, t, busy, error, submit }: FormProps) {
  const [governorate, setGovernorate] = useState(order.address?.governorate ?? "");
  const [city, setCity] = useState(order.address?.city ?? "");
  const [details, setDetails] = useState(order.address?.details ?? "");
  const side = readingTextClass(locale);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit({ action: "address", governorate, city, details });
  };
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        <span className={cn(SOFT_LABEL, side)}>{t(S.governorate)}</span>
        <select required value={governorate} onChange={(e) => setGovernorate(e.target.value)} className={cn(SOFT_FIELD, side)}>
          <option value="" disabled>
            {t(S.pickGovernorate)}
          </option>
          {IRAQ_GOVERNORATES.map((g) => (
            <option key={g.code} value={g.code}>
              {governorateLabel(g.code, locale)}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className={cn(SOFT_LABEL, side)}>{t(S.area)}</span>
        <input required minLength={2} maxLength={120} value={city} onChange={(e) => setCity(e.target.value)} className={cn(SOFT_FIELD, side)} />
      </label>
      <label className="block">
        <span className={cn(SOFT_LABEL, side)}>{t(S.addressDetails)}</span>
        <textarea required minLength={3} maxLength={500} rows={3} value={details} onChange={(e) => setDetails(e.target.value)} className={cn(SOFT_FIELD, side)} />
      </label>
      <SubmitRow label={t(S.save)} busy={busy} error={error} locale={locale} />
    </form>
  );
}

export function PhoneForm({ order, locale, t, busy, error, submit }: FormProps) {
  const [phone, setPhone] = useState(order.phone);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit({ action: "phone", phone });
      }}
    >
      <label className="block">
        <span className={cn(SOFT_LABEL, readingTextClass(locale))}>{t(S.phone)}</span>
        <input
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          maxLength={20}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={error === "phone" || undefined}
          className={cn(SOFT_FIELD, "text-center text-xl font-bold tabular-nums")}
        />
      </label>
      <p className={cn("mt-2 font-bk-body text-[13px] text-bk-ink-soft", readingTextClass(locale))}>{t(S.phoneBody)}</p>
      <SubmitRow label={t(S.save)} busy={busy} error={error} locale={locale} />
    </form>
  );
}
