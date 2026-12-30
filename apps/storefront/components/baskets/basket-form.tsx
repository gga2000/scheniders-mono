"use client";

import { useEffect, useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { maskIraqiMobileLastTwo, resolveI18n, type LocaleCode } from "@scheniders/shared";
import type { PromiseSettings } from "@scheniders/shared/service-promises";
import { readCustomerMemory, writeCustomerMemory } from "@scheniders/sections/helpers/customer-memory";
import { EARLY_FORM } from "@scheniders/sections/helpers/early-form";
import { OrderButton, useOrderButton } from "@scheniders/sections/helpers/order-button";
import { RecipientFields, useRecipient, type KnownRecipient, type WrittenRecipient } from "@scheniders/sections/helpers/recipient-fields";
import { useStoreBase } from "@scheniders/sections/helpers/store-context";
import { warmOrderRoute } from "@scheniders/sections/helpers/submit-order";
import { goToThankYou, type OrderReceipt } from "@scheniders/sections/helpers/thank-you";
import { useEarlyFormInput } from "@scheniders/sections/helpers/use-early-form-input";
import { useSay } from "@scheniders/sections/helpers/voice";
import { whatsappLink } from "@scheniders/sections/helpers/whatsapp";
import { BASKET_BODY, BASKET_PAGE, BottomBar } from "./basket-page";
import { staleWhy } from "./stale";
import { S } from "./strings";

const ORDER_URL = "/api/basket/order";

/**
 * The basket the team sent, as the customer orders it: `children` is the
 * basket itself, drawn by the server; under it only what the team did not
 * know, and the one button. A basket that changed meanwhile is shown again
 * before anything is ordered.
 */
export function BasketForm({ tenantId, code, mark, url, locale, known, promises, receipt, whatsapp, children }: {
  tenantId: string;
  code: string;
  /** basketMark of what `children` shows. */
  mark: string;
  /** The page's own address, for a message to the shop. */
  url: string;
  locale: LocaleCode;
  known: KnownRecipient;
  promises: PromiseSettings;
  receipt: OrderReceipt;
  whatsapp: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const say = useSay(locale);
  const base = useStoreBase();
  const formRef = useRef<HTMLFormElement>(null);
  const [refreshing, startRefresh] = useTransition();
  const recipient = useRecipient(known, locale);
  const { fill, form, asks } = recipient;
  const wrote = useRef<WrittenRecipient>({});

  useEffect(() => {
    const memory = readCustomerMemory(tenantId);
    // This phone may have ordered for somebody else than the basket is for.
    if (memory && (known.phone === null || maskIraqiMobileLastTwo(memory.phone) === known.phone)) fill(memory);
  }, [tenantId, known.phone, fill]);
  useEarlyFormInput(formRef);
  useEffect(() => warmOrderRoute(ORDER_URL), []);

  const { press, answer, trouble } = useOrderButton({
    url: ORDER_URL,
    locale,
    async order() {
      const written = await recipient.check();
      if (!written) return null;
      wrote.current = written;
      return { tenant_id: tenantId, code, mark, ...written };
    },
    placed(order) {
      // Only what they wrote themselves is theirs to keep on this phone.
      const { customer_name, phone, address_details, governorate_code } = wrote.current;
      if (customer_name && phone && address_details && governorate_code) {
        writeCustomerMemory(tenantId, { customer_name, phone, address_details, governorate_code });
      }
      goToThankYou(base, order, receipt);
    },
    refused(_status, data) {
      const why = staleWhy(data);
      if (why === undefined) return undefined;
      startRefresh(() => router.refresh());
      return why === "changed" ? say(S.changed) : null;
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    void press();
  }

  return (
    <form ref={formRef} noValidate {...EARLY_FORM} onSubmit={submit} className={BASKET_PAGE}>
      <div className={BASKET_BODY}>
        {children}
        <div className="mt-3.5">
          <RecipientFields recipient={recipient} promises={promises} locale={locale} id="basket" />
        </div>
      </div>
      <BottomBar>
        <OrderButton
          label={say(S.order)}
          answer={answer}
          busy={refreshing}
          trouble={trouble}
          whatsappHref={whatsappLink(whatsapp, `${resolveI18n(S.sayOrder, locale)}\n${url}\n${asks.address ? form.address_details : ""}`.trim())}
          locale={locale}
        />
      </BottomBar>
    </form>
  );
}
