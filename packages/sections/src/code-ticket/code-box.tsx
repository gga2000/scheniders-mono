"use client";

import type { LocaleCode } from "@scheniders/shared";
import { cs } from "../cart_checkout.strings";
import { readsRtl } from "../helpers/reading";
import { cn } from "../helpers/utils";
import { CodeField } from "./code-field";
import { CodeTicket } from "./code-ticket";
import { RemoveCode } from "./remove-code";
import { TicketSpot } from "./ticket-spot";
import type { StoreCode } from "./use-store-code";

const LINE = "font-bk-body text-[13px] font-bold";

/** «عندك كود خصم؟» at the top of the soft bill: the field, or the ticket of the code that is on. */
export function CodeBox({
  locale,
  store,
  gives,
  counts,
  worksFrom,
  forms,
  onType,
  onApply,
}: {
  locale: LocaleCode;
  store: StoreCode;
  /** What the ticket's end says. */
  gives: string;
  /** The bill counts the code: the end is off. */
  counts: boolean;
  /** The basket the code needs, as a price, while it is not met. */
  worksFrom: string | null;
  /** The field is turning into the ticket right now. */
  forms: boolean;
  onType: () => void;
  onApply: () => void;
}) {
  const rtl = readsRtl(locale);
  const { on, answer } = store;
  const waits = on !== null && !counts && !forms;
  return (
    <div className="space-y-1.5 py-3" data-code-box>
      <div className={cn("flex min-h-5 items-center justify-between gap-3", rtl && "flex-row-reverse")}>
        {on === null ? (
          <label htmlFor="cart-promo-input" className={cn(LINE, "text-bk-ink-soft")}>
            {cs("promoLabel", locale)}
          </label>
        ) : (
          <p role="status" className={cn(LINE, "text-bk-ink-soft")}>
            {waits && worksFrom ? cs("promoFrom", locale, { amount: worksFrom }) : cs("promoApplied", locale)}
          </p>
        )}
        {answer === "no" && (
          <p id="cart-promo-status" role="alert" className={cn(LINE, "text-bk-danger")}>
            {cs("promoInvalid", locale)}
          </p>
        )}
        {on !== null && <RemoveCode code={on} locale={locale} busy={store.busy} onRemove={() => void store.remove()} />}
      </div>
      <TicketSpot
        forms={forms}
        field={
          <CodeField
            id="cart-promo-input"
            statusId="cart-promo-status"
            locale={locale}
            value={on ?? store.typed}
            wrong={answer === "no"}
            busy={forms || (store.busy && on === null)}
            onChange={store.type}
            onFocus={onType}
            onApply={onApply}
          />
        }
        ticket={on !== null && <CodeTicket code={on} gives={gives} torn={counts} rtl={rtl} look="soft" />}
      />
    </div>
  );
}
