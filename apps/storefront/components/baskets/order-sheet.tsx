"use client";

import { useId, type FormEvent, type ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import type { SectionTenant } from "@scheniders/sections";
import { DeliveryChips } from "@scheniders/sections/helpers/delivery-chips.client";
import { OrderButton } from "@scheniders/sections/helpers/order-button";
import { OwnRecipientFields } from "@scheniders/sections/helpers/own-recipient";
import { readingTextClass } from "@scheniders/sections/helpers/reading";
import { SOFT_LABEL } from "@scheniders/sections/helpers/soft-commerce";
import { SorryCreditLine } from "@scheniders/sections/helpers/sorry-credit-line";
import { cn } from "@scheniders/sections/helpers/utils";
import { useSay } from "@scheniders/sections/helpers/voice";
import { Sheet } from "@/components/order-page/sheet";
import { BillLines, BillTotal } from "./bill";
import { S } from "./strings";
import type { OwnOrder } from "./use-own-order";

/** The last step of `useOwnOrder`, from the bottom of the phone: what is ordered (`children`), where it goes, when, what it comes to, and the one button. */
export function OrderSheet({ title, order: { own, bill, sorryCredit, times, press, answer, refreshing, trouble }, tenant, delivery, whatsappHref, onClose, locale, children, foot }: {
  title: string;
  order: OwnOrder;
  tenant: SectionTenant;
  /** What the page calls the delivery; null leaves its line out. */
  delivery: string | null;
  /** The shop's chat with this order written in it. */
  whatsappHref: string | null;
  onClose: () => void;
  locale: LocaleCode;
  children?: ReactNode;
  /** Under the button. */
  foot?: ReactNode;
}) {
  const id = useId();
  const say = useSay(locale);

  function submit(event: FormEvent) {
    event.preventDefault();
    void press();
  }

  return (
    <Sheet title={title} locale={locale} onClose={onClose}>
      <form noValidate onSubmit={submit}>
        {children}
        <OwnRecipientFields own={own} promises={tenant.store_config_v2?.commerce} locale={locale} id={id} />
        {times ? (
          <div className="mt-3">
            <p id={`${id}-when`} className={cn(SOFT_LABEL, readingTextClass(locale))}>{say(S.when)}</p>
            <DeliveryChips tenantId={tenant.id} options={times.open} selected={times.taken} locale={locale} labelledBy={`${id}-when`} />
          </div>
        ) : null}
        <div className="mt-3">
          <SorryCreditLine credit={sorryCredit} used={bill.credit} locale={locale} />
          <BillLines bill={bill} delivery={delivery} locale={locale} />
        </div>
        <div className="sticky bottom-0 -mx-4 -mb-[max(1.25rem,env(safe-area-inset-bottom))] bg-bk-surface px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <BillTotal bill={bill} atDoor locale={locale} />
          <div className="mt-3">
            <OrderButton
              label={say(S.order)}
              answer={answer}
              busy={refreshing}
              trouble={trouble}
              whatsappHref={whatsappHref}
              locale={locale}
            />
          </div>
          {foot}
        </div>
      </form>
    </Sheet>
  );
}
