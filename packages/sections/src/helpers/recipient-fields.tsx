"use client";

// =====================================================================
// Who the order goes to, asked only for what is missing
// =====================================================================
// Three pages end in one button that orders: a basket the team sent, a basket
// several people filled, and the last order again. Each already knows some of
// the customer. What it knows stays a line with «غيّره» beside it, never the
// name, the number or the address itself; what it does not know is a field.
// A field opened by «غيّره» and left empty keeps what was known.
// =====================================================================

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { normalizeIraqiMobile, type I18nString, type LocaleCode } from "@scheniders/shared";
import type { GovernorateCode } from "@scheniders/shared/governorates";
import type { PromiseSettings } from "@scheniders/shared/service-promises";
import { useArrivalDay } from "../pdp_express/arrival-day";
import { phoneDigits, phoneIssue } from "../pdp_express/phone";
import { phoneIssueLine, xs } from "../pdp_express/text";
import { usePhoneInput } from "../pdp_express/use-phone-input";
import { AddressBox, CHANGE_LINK, FIELD_BOX, FIELD_BOX_INPUT, FIELD_BOX_NAME, FIELD_ERROR, PlaceCard } from "./address-box";
import { ADDRESS_STRINGS } from "./address-strings";
import { prefillFromMemory, type CustomerDetails } from "./customer-memory";
import { orderFieldMessage } from "./order-submission";
import { MaterialIcon } from "./primitives";
import { readingRowClass, readingTextClass } from "./reading";
import { useAddressFinder, type AddressFinder } from "./use-address-finder";
import { cn } from "./utils";
import { useSay, useVoice } from "./voice";

export const RECIPIENT_STRINGS = {
  change: { en: "Change", ar: "غيّره", ku: "بیگۆڕە" },
  callOn: { en: "We'll call you on", ar: "نتصل بيك على", ku: "پەیوەندیت پێوە دەکەین لەسەر" },
  addressKnown: { en: "We have your address", ar: "عنوانك مكتوب عدنا", ku: "ناونیشانەکەت لامانە" },
  phoneMissing: { en: "Write your mobile number.", ar: "اكتب رقم موبايلك.", ku: "ژمارەی مۆبایلەکەت بنووسە." },
} satisfies Record<string, I18nString>;

/** What the page has of the customer already. */
export interface KnownRecipient {
  name: boolean;
  /** The number, masked: «07•• ••• ••67». */
  phone: string | null;
  address: boolean;
  /** Hours an order to that address takes, as the store promises; the address itself stays on the server. */
  arrivalHours: number | null;
  /** Where it is expected to go when the address is not known yet: settles an area that is in several governorates. */
  governorate?: GovernorateCode | null;
}

/** What the customer wrote; what they left is not in it. */
export interface WrittenRecipient {
  customer_name?: string;
  phone?: string;
  address_details?: string;
  governorate_code?: GovernorateCode;
}

export type RecipientForm = { customer_name: string; phone: string; address_details: string; governorate_code: string };
type Field = keyof RecipientForm;
type Errors = Partial<Record<Field, string>>;

const EMPTY: RecipientForm = { customer_name: "", phone: "", address_details: "", governorate_code: "" };
/** As they stand on the page. */
const ORDER = ["customer_name", "phone", "address_details", "governorate_code"] as const satisfies readonly Field[];

export interface Recipient {
  known: KnownRecipient;
  form: RecipientForm;
  /** The name, number or address the customer is asked for now. */
  asks: { name: boolean; phone: boolean; address: boolean };
  errors: Errors;
  finder: AddressFinder;
  set: (field: Field, value: string) => void;
  /** Fills in what this browser remembers of its own customer; what was typed stays. */
  fill: (memory: Partial<CustomerDetails>) => void;
  /** «غيّره»: opens the field and moves into it. */
  change: (what: "phone" | "address") => void;
  /** What to order with, or null after showing the first thing to fix. */
  check: () => Promise<WrittenRecipient | null>;
  /** Notes where a field stands, so a mistake in it can be shown. */
  bind: (field: Field) => (el: HTMLElement | null) => void;
}

/** `remembered`: details the page already has of its customer, to stand in the fields from the first look. */
export function useRecipient(known: KnownRecipient, locale: LocaleCode, remembered: Partial<CustomerDetails> = {}): Recipient {
  const [form, setForm] = useState<RecipientForm>(() => prefillFromMemory({ ...EMPTY, governorate_code: known.governorate ?? "" }, remembered).next);
  const [changing, setChanging] = useState({ phone: false, address: false });
  const [errors, setErrors] = useState<Errors>({});
  const places = useRef<Partial<Record<Field, HTMLElement | null>>>({});
  const goTo = useRef<Field | null>(null);
  // After the render that shows the field, or what is wrong with it.
  useLayoutEffect(() => {
    const field = goTo.current;
    if (!field) return;
    goTo.current = null;
    places.current[field]?.focus();
  });

  const fill = useCallback((memory: Partial<CustomerDetails>) => setForm((was) => prefillFromMemory(was, memory).next), []);
  function set(field: Field, value: string) {
    setForm((was) => ({ ...was, [field]: value }));
    setErrors((was) => (was[field] ? { ...was, [field]: undefined } : was));
  }
  // Only what the page asks for is read or sent: `fill` also reaches the fields
  // behind a line with «غيّره».
  const asks = { name: !known.name, phone: known.phone === null || changing.phone, address: !known.address || changing.address };
  const address = asks.address ? form.address_details : "";
  const finder = useAddressFinder({
    text: address,
    governorate: form.governorate_code,
    setGovernorate: (code) => set("governorate_code", code),
  });
  const voice = useVoice();
  const words = useSay(locale);
  const say = (key: keyof typeof RECIPIENT_STRINGS) => words(RECIPIENT_STRINGS[key]);

  return {
    known,
    form,
    asks,
    errors,
    finder,
    set,
    fill,
    change(what) {
      goTo.current = what === "phone" ? "phone" : "address_details";
      setChanging((was) => ({ ...was, [what]: true }));
    },
    async check() {
      const wrong: Errors = {};
      const written: WrittenRecipient = {};

      const name = asks.name ? form.customer_name.trim() : "";
      if (name) written.customer_name = name;
      else if (!known.name) wrong.customer_name = voice(orderFieldMessage("customer_name", locale));

      const digits = asks.phone ? phoneDigits(form.phone) : "";
      const issue = phoneIssue(digits, true);
      const phone = normalizeIraqiMobile(digits);
      if (issue) wrong.phone = voice(phoneIssueLine(issue, digits, locale));
      else if (phone) written.phone = phone;
      else if (known.phone === null) wrong.phone = say("phoneMissing");

      if (address.trim()) {
        const { governorate, tellsMore } = await finder.settle();
        if (!governorate) wrong.governorate_code = words(ADDRESS_STRINGS.governorateMissing);
        else if (!tellsMore) wrong.address_details = words(ADDRESS_STRINGS.short);
        else {
          written.address_details = address.trim();
          written.governorate_code = governorate;
        }
      } else if (!known.address) wrong.address_details = words(ADDRESS_STRINGS.missing);

      const first = ORDER.find((field) => wrong[field]);
      goTo.current = first ?? null;
      setErrors(wrong);
      return first ? null : written;
    },
    bind: (field) => (el) => {
      places.current[field] = el;
    },
  };
}

/** The fields and lines of `useRecipient`, in the order they are asked. `id` keeps two forms on one page apart. */
export function RecipientFields({ recipient, promises, locale, id }: { recipient: Recipient; promises: PromiseSettings; locale: LocaleCode; id: string }) {
  const { known, form, asks, errors, finder, set, change, bind } = recipient;
  const row = readingRowClass(locale);
  const side = readingTextClass(locale);
  const voice = useVoice();
  const words = useSay(locale);
  const say = (key: keyof typeof RECIPIENT_STRINGS) => words(RECIPIENT_STRINGS[key]);
  const phone = usePhoneInput(form.phone, (value) => set("phone", value));
  const knownDay = useArrivalDay(asks.address ? null : known.arrivalHours, locale);

  const a11y = (field: Field) => ({
    id: `${id}-${field}`,
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `${id}-${field}-error` : undefined,
  });
  const wrong = (field: Field) =>
    errors[field] ? (
      <p id={`${id}-${field}-error`} role="alert" className={cn(FIELD_ERROR, side)}>
        {errors[field]}
      </p>
    ) : null;
  const changeButton = (what: "phone" | "address") => (
    <button type="button" onClick={() => change(what)} className={cn(CHANGE_LINK, "inline-flex underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus")}>
      {say("change")}
    </button>
  );
  const phoneField = (
    <div>
      <label className={FIELD_BOX}>
        <span className={cn(FIELD_BOX_NAME, side)}>{voice(xs("phoneLabel", locale))}</span>
        <input
          type="tel"
          name="phone"
          required={known.phone === null}
          dir="ltr"
          inputMode="tel"
          autoComplete="tel-national"
          enterKeyHint="next"
          placeholder={known.phone ?? "07XX XXX XXXX"}
          value={form.phone}
          onChange={phone.onChange}
          className={cn(FIELD_BOX_INPUT, "text-[17px] font-bold tabular-nums tracking-wide", side)}
          {...a11y("phone")}
          ref={(el) => {
            phone.bind(el);
            bind("phone")(el);
          }}
        />
      </label>
      {wrong("phone")}
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      {asks.name ? (
        <div>
          <label className={FIELD_BOX}>
            <span className={cn(FIELD_BOX_NAME, side)}>{voice(xs("nameLabel", locale))}</span>
            <input
              type="text"
              name="name"
              required
              dir="auto"
              maxLength={200}
              autoComplete="name"
              enterKeyHint="next"
              value={form.customer_name}
              onChange={(e) => set("customer_name", e.target.value)}
              className={cn(FIELD_BOX_INPUT, side)}
              {...a11y("customer_name")}
              ref={bind("customer_name")}
            />
          </label>
          {wrong("customer_name")}
        </div>
      ) : null}
      {known.phone === null ? phoneField : null}

      {asks.address ? (
        <AddressBox
          finder={finder}
          value={form.address_details}
          onChange={(text) => set("address_details", text)}
          locale={locale}
          promises={promises}
          field={{ ...a11y("address_details"), ref: bind("address_details") }}
          error={errors.address_details}
          governorateField={{ ...a11y("governorate_code"), ref: bind("governorate_code") }}
          governorateError={errors.governorate_code}
        />
      ) : (
        <PlaceCard title={say("addressKnown")} change={changeButton("address")} day={knownDay} locale={locale} />
      )}

      {known.phone === null ? null : asks.phone ? (
        phoneField
      ) : (
        <div className={cn("flex items-center justify-between gap-3 px-1", row)}>
          <div className={cn("flex min-w-0 items-center gap-2 font-bk-body text-sm text-bk-ink-soft", row)}>
            <MaterialIcon name="call" className="shrink-0 text-lg" />
            <p className={side}>
              {say("callOn")} <bdi className="whitespace-nowrap font-bold tabular-nums text-bk-ink">{known.phone}</bdi>
            </p>
          </div>
          {changeButton("phone")}
        </div>
      )}
    </div>
  );
}
