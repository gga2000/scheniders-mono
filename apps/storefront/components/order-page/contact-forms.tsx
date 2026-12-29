"use client";

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { AddressBox } from "@scheniders/sections/helpers/address-box";
import { addressWithArea } from "@scheniders/sections/helpers/customer-memory";
import { SOFT_FIELD, SOFT_LABEL } from "@scheniders/sections/helpers/soft-commerce";
import { readingTextClass } from "@scheniders/sections/helpers/reading";
import { useAddressBox } from "@scheniders/sections/helpers/use-address-box";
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
  const [details, setDetails] = useState(() => (order.address ? addressWithArea(order.address.details, order.address.city) : ""));
  const [finding, setFinding] = useState(false);
  const address = useAddressBox({ text: details, governorate, setGovernorate, locale });
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setFinding(true);
        const place = await address.place();
        setFinding(false);
        if (place) submit({ action: "address", governorate: place, details });
      }}
    >
      <AddressBox
        {...address.box}
        value={details}
        onChange={setDetails}
        locale={locale}
        // The page itself says when the order arrives.
        promises={null}
        dress={{ label: SOFT_LABEL, input: SOFT_FIELD }}
      />
      <SubmitRow label={t(S.save)} busy={busy || finding} error={error} locale={locale} />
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
