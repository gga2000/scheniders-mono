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
import { whatsappLink } from "@scheniders/sections/helpers/whatsapp";
import { S } from "./strings";

const ORDER_URL = "/api/basket/order";

/** The basket stopped being what the page shows while the customer was on it. */
function staleWhy(data: unknown): unknown {
  return typeof data === "object" && data !== null && "stale" in data ? data.stale : undefined;
}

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

  const { press, busy, trouble } = useOrderButton({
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
      return why === "changed" ? resolveI18n(S.changed, locale) : null;
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    void press();
  }

  return (
    <form ref={formRef} noValidate {...EARLY_FORM} onSubmit={submit} className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col text-bk-ink">
      <div className="px-4 pb-6 pt-[18px]">
        {children}
        <div className="mt-3.5">
          <RecipientFields recipient={recipient} promises={promises} locale={locale} id="basket" />
        </div>
      </div>
      <div className="sticky bottom-0 z-20 mt-auto border-t border-bk-divider bg-bk-surface px-4 pb-[max(18px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_20px_rgb(0_0_0/0.06)]">
        <OrderButton
          label={resolveI18n(S.order, locale)}
          busy={busy || refreshing}
          trouble={trouble}
          whatsappHref={whatsappLink(whatsapp, `${resolveI18n(S.sayOrder, locale)}\n${url}\n${asks.address ? form.address_details : ""}`.trim())}
          locale={locale}
        />
      </div>
    </form>
  );
}
