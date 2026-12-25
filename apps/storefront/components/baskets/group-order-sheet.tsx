"use client";

import type { FormEvent } from "react";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import type { PromiseSettings } from "@scheniders/shared/service-promises";
import { OrderButton } from "@scheniders/sections/helpers/order-button";
import { OwnRecipientFields } from "@scheniders/sections/helpers/own-recipient";
import { SorryCreditLine } from "@scheniders/sections/helpers/sorry-credit-line";
import { whatsappLink } from "@scheniders/sections/helpers/whatsapp";
import { Sheet } from "@/components/order-page/sheet";
import { BillLines, BillTotal } from "./group-bill";
import { gw } from "./group-strings";
import { S } from "./strings";
import type { GroupOrder } from "./use-group-order";

/** The last step for whoever pays: where it goes, what it comes to, and the order. */
export function GroupOrderSheet({ order: { own, bill, sorryCredit, press, answer, refreshing, trouble }, promises, url, whatsapp, locale, onClose }: {
  order: GroupOrder;
  promises: PromiseSettings;
  url: string;
  whatsapp: string | null;
  locale: LocaleCode;
  onClose: () => void;
}) {
  const address = own.card ? own.card.address_details : own.recipient.form.address_details;

  function submit(event: FormEvent) {
    event.preventDefault();
    void press();
  }

  return (
    <Sheet title={gw("where", locale)} locale={locale} onClose={onClose}>
      <form noValidate onSubmit={submit}>
        <OwnRecipientFields own={own} promises={promises} locale={locale} id="group" />
        <div className="mt-3">
          <SorryCreditLine credit={sorryCredit} used={bill.credit} locale={locale} />
          <BillLines bill={bill} locale={locale} />
        </div>
        <div className="sticky bottom-0 -mx-4 -mb-[max(1.25rem,env(safe-area-inset-bottom))] bg-bk-surface px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <BillTotal bill={bill} atDoor locale={locale} />
          <div className="mt-3">
            <OrderButton
              label={resolveI18n(S.order, locale)}
              answer={answer}
              busy={refreshing}
              trouble={trouble}
              whatsappHref={whatsappLink(whatsapp, `${gw("sayOrder", locale)}\n${url}\n${address}`.trim())}
              locale={locale}
            />
          </div>
        </div>
      </form>
    </Sheet>
  );
}
