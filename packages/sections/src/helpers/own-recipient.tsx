"use client";

// =====================================================================
// Who an order of this phone's own goes to
// =====================================================================
// A phone that ordered before knows its customer: the name, the number and
// the address stand as one card, and «غيّره» opens them as the usual fields
// (recipient-fields.tsx), filled in. Any other phone gets the fields at once.
// =====================================================================

import { useState } from "react";
import { maskIraqiMobile, type LocaleCode } from "@scheniders/shared";
import { resolveGovernorate, type GovernorateCode } from "@scheniders/shared/governorates";
import { roadNoticeFor } from "@scheniders/shared/road-notice";
import { governorateDeliveryHours, type PromiseSettings } from "@scheniders/shared/service-promises";
import { useArrivalDay } from "../pdp_express/arrival-day";
import { CHANGE_LINK, PlaceCard } from "./address-box";
import type { CustomerDetails } from "./customer-memory";
import { readsRtl } from "./reading";
import { RECIPIENT_STRINGS, RecipientFields, useRecipient, type Recipient, type WrittenRecipient } from "./recipient-fields";
import { RoadNotice } from "./road-notice";
import { cn } from "./utils";
import { useSay } from "./voice";

/** The backup number comes along unseen, so only with the card as it stood. */
export type OwnDetails = Required<WrittenRecipient> & Pick<CustomerDetails, "alt_phone">;

/** What is remembered of the customer, when an order could go out with it as it is. */
function detailsOf(memory: CustomerDetails | null): OwnDetails | null {
  const governorate = memory && resolveGovernorate(memory.governorate_code)?.code;
  if (!memory || !governorate || !memory.customer_name || !memory.address_details || !maskIraqiMobile(memory.phone)) return null;
  const { customer_name, phone, address_details, alt_phone } = memory;
  return { customer_name, phone, address_details, governorate_code: governorate, ...(alt_phone ? { alt_phone } : {}) };
}

export interface OwnRecipient {
  /** Shown as a card; null while the fields are open. */
  card: OwnDetails | null;
  recipient: Recipient;
  /** Where it goes, as far as that is known. */
  governorate: GovernorateCode | null;
  /** Takes in what the phone remembers, else the name the customer gave on this page; what was typed stays. */
  recall: (memory: CustomerDetails | null, name?: string) => void;
  change: () => void;
  /** What to order with, or null after showing the first thing to fix. */
  check: () => Promise<OwnDetails | null>;
}

/** `governorate`: where it is expected to go before anything is known of the customer. `remembered`: what the page itself has of them. */
export function useOwnRecipient(governorate: GovernorateCode | null, locale: LocaleCode, remembered: CustomerDetails | null = null): OwnRecipient {
  const [memory, setMemory] = useState(remembered);
  const [changing, setChanging] = useState(false);
  // Behind a card the fields stay empty: nothing reads an address nobody is asked for.
  const start = detailsOf(remembered) ? null : remembered;
  const recipient = useRecipient({ name: false, phone: null, address: false, arrivalHours: null, governorate }, locale, start ?? undefined);
  const card = changing ? null : detailsOf(memory);
  return {
    card,
    recipient,
    governorate: card?.governorate_code ?? resolveGovernorate(recipient.form.governorate_code)?.code ?? null,
    recall(known, name) {
      setMemory(known);
      if (!detailsOf(known)) recipient.fill({ ...known, customer_name: known?.customer_name || name });
    },
    change() {
      if (memory) recipient.fill(memory);
      setChanging(true);
      recipient.change("address");
    },
    async check() {
      if (card) return card;
      const { customer_name, phone, address_details, governorate_code } = (await recipient.check()) ?? {};
      return customer_name && phone && address_details && governorate_code ? { customer_name, phone, address_details, governorate_code } : null;
    },
  };
}

/** The card or the fields of `useOwnRecipient`. `id` keeps two forms on one page apart. */
export function OwnRecipientFields({ own: { card, recipient, change }, promises, locale, id }: { own: OwnRecipient; promises: PromiseSettings; locale: LocaleCode; id: string }) {
  // A late road says the day itself, and why.
  const usual = card !== null && roadNoticeFor(promises, card.governorate_code) === null;
  const day = useArrivalDay(usual ? governorateDeliveryHours(promises, card.governorate_code) : null, locale);
  const say = useSay(locale);
  if (!card) return <RecipientFields recipient={recipient} promises={promises} locale={locale} id={id} />;
  return (
    <div>
      <PlaceCard
        title={
          <>
            {card.customer_name}
            {readsRtl(locale) ? "، " : ", "}
            <bdi className="whitespace-nowrap tabular-nums">{maskIraqiMobile(card.phone)}</bdi>
          </>
        }
        sub={card.address_details}
        change={
          <button type="button" onClick={change} className={cn(CHANGE_LINK, "inline-flex underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus")}>
            {say(RECIPIENT_STRINGS.change)}
          </button>
        }
        day={day}
        locale={locale}
      />
      <RoadNotice settings={promises} governorate={card.governorate_code} locale={locale} className="mt-2" />
    </div>
  );
}
