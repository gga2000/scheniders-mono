"use client";

import { formatHours, type LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "@scheniders/sections/helpers/format";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingRowClass, readingTextClass } from "@scheniders/sections/helpers/reading";
import { cn } from "@scheniders/sections/helpers/utils";
import type { OrderPageData, OrderPageMoney, OrderPageOrder } from "@/lib/order-page-view";
import type { Say } from "./parts";
import { LineImage } from "./product-picker";
import { S } from "./strings";

/** One screen to hold up at the door: what to pay, what is inside, what the
 *  shop agreed to. Big enough for the driver to read from arm's length. */
export function DoorCard({ order, money, door, locale, t, onWrong }: { order: OrderPageOrder; money: OrderPageMoney; door: OrderPageData["door"]; locale: LocaleCode; t: Say; onWrong: (() => void) | null }) {
  const { amount, currency } = formatPriceParts(money.pay || money.collect, locale);
  const row = readingRowClass(locale);
  const side = readingTextClass(locale);
  const agreed = [
    ...(door.open_before_paying ? [t(S.doorOpen)] : []),
    ...(door.exchange_days !== null ? [t(S.doorExchange).replace("{time}", formatHours(door.exchange_days * 24, locale))] : []),
  ];
  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-bk-ink px-5 py-8 text-center text-bk-surface">
        <p className="font-bk-body text-base font-bold opacity-80">{t(money.pay > 0 ? S.doorBack : order.paid ? S.doorPaid : S.doorPay)}</p>
        <p className="mt-1 font-bk-display text-[clamp(3rem,18vw,4.75rem)] font-black leading-none tabular-nums">{amount}</p>
        <p className="mt-2 font-bk-body text-lg font-bold">{currency}</p>
        {money.collect > 0 ? <p className="mt-3 font-bk-body text-sm opacity-80">{t(S.doorNothingMore)}</p> : null}
      </div>

      {agreed.length > 0 ? (
        <section>
          <h3 className={cn("mb-2 font-bk-body text-[13px] font-bold text-bk-ink-soft", side)}>{t(S.doorAllowed)}</h3>
          <ul className="space-y-2">
            {agreed.map((line) => (
              <li key={line} className={cn("flex items-center gap-3 rounded-bk-card bg-bk-success/15 px-4 py-3", row)}>
                <MaterialIcon name="check_circle" className="shrink-0 text-2xl" />
                <span className={cn("font-bk-body text-base font-bold", side)}>{line}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <h3 className={cn("mb-2 font-bk-body text-[13px] font-bold text-bk-ink-soft", side)}>{t(S.doorInside)}</h3>
        <ul className="divide-y divide-bk-divider rounded-bk-card border-bk border-bk-divider">
          {order.lines.map((l) => (
            <li key={l.index} className={cn("flex items-center gap-3 p-3", row)}>
              <LineImage src={l.image_url} />
              <span className={cn("min-w-0 flex-1 font-bk-body text-base font-bold", side)}>
                {l.name}
                {l.variant_name ? <span className="block text-sm font-normal text-bk-ink-soft">{l.variant_name}</span> : null}
              </span>
              <span className="shrink-0 font-bk-display text-xl font-black tabular-nums">
                <bdi>×{l.quantity}</bdi>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-center font-bk-body text-sm text-bk-ink-soft">
        {t(S.orderNumber)} <bdi className="font-bold tabular-nums">{order.number}</bdi>
      </p>
      {onWrong ? (
        <button type="button" onClick={onWrong} className={cn("flex min-h-[52px] w-full items-center justify-center gap-2 rounded-bk-input border-bk border-bk-danger/40 font-bk-body text-[15px] font-bold text-bk-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus", row)}>
          <MaterialIcon name="error" className="text-xl" />
          {t(S.doorWrong)}
        </button>
      ) : null}
    </div>
  );
}
