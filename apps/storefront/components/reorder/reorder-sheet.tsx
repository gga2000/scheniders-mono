"use client";

import { useState } from "react";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import type { GovernorateCode } from "@scheniders/shared/governorates";
import { lineQuantityText, qtyLabel } from "@scheniders/shared/sell-unit";
import type { SectionTenant } from "@scheniders/sections";
import { readCustomerMemory } from "@scheniders/sections/helpers/customer-memory";
import { forgetCustomer } from "@scheniders/sections/helpers/forget-customer";
import { formatPrice } from "@scheniders/sections/helpers/format";
import { readingRowClass, readingTextClass } from "@scheniders/sections/helpers/reading";
import { SoftStepper } from "@scheniders/sections/helpers/soft-stepper";
import { cn } from "@scheniders/sections/helpers/utils";
import { useSay } from "@scheniders/sections/helpers/voice";
import { whatsappCartLink } from "@scheniders/sections/helpers/whatsapp";
import { OrderSheet } from "@/components/baskets/order-sheet";
import { PiecePhoto } from "@/components/baskets/piece-photo";
import { Amount } from "@/components/baskets/receipt";
import { S } from "@/components/baskets/strings";
import type { LastOrder } from "@/lib/reorder";
import { R } from "./strings";
import { useReorder, type ReorderPiece } from "./use-reorder";

/** The last order again, on one look: its pieces, where it goes, the day, the total and one button. Closed it keeps what was changed. */
export function ReorderSheet({ open, tenant, last, governorate, whatsapp, locale, onClose, onForgotten }: {
  open: boolean;
  tenant: SectionTenant;
  last: LastOrder;
  /** Where this phone's last order went. */
  governorate: GovernorateCode | null;
  whatsapp: string | null;
  locale: LocaleCode;
  onClose: () => void;
  onForgotten: () => void;
}) {
  // It is only ever drawn after a tap, so the phone's own memory can be read at once.
  const [customer] = useState(() => last.customer ?? readCustomerMemory(tenant.id));
  const { pieces, items, change, order } = useReorder({ tenant, lines: last.lines, customer, governorate, locale });
  if (!open) return null;

  const { own, bill } = order;
  const { customer_name, phone, address_details } = own.card ?? own.recipient.form;
  const freeDelivery = bill.delivery.known && bill.delivery.fee_iqd === 0;
  return (
    <OrderSheet
      title={resolveI18n(R.again, locale)}
      order={order}
      tenant={tenant}
      delivery={freeDelivery ? null : resolveI18n(S.delivery, locale)}
      whatsappHref={whatsappCartLink(
        whatsapp,
        {
          items: items.map(({ name, variant_name, quantity }) => ({ name, variant: variant_name, quantity })),
          total: { amount: formatPrice(bill.total, locale), withDelivery: bill.delivery.known },
          customer: { name: customer_name, phone, address: address_details },
        },
        locale,
      )}
      onClose={onClose}
      locale={locale}
      foot={<ForgetMe tenantId={tenant.id} onForgotten={onForgotten} locale={locale} />}
    >
      <ul className="mb-2 divide-y divide-bk-divider">
        {pieces.map((piece) => (
          // An order has at least one piece in it.
          <Piece key={piece.key} piece={piece} least={items.length === 1 && piece.quantity > 0 ? 1 : 0} onChange={(quantity) => change(piece, quantity)} locale={locale} />
        ))}
      </ul>
    </OrderSheet>
  );
}

function Piece({ piece: { line, quantity, price }, least, onChange, locale }: { piece: ReorderPiece; least: number; onChange: (quantity: number) => void; locale: LocaleCode }) {
  const { title, variant, image, unit, unit_step, most } = line;
  const off = quantity === 0;
  return (
    <li className={cn("flex items-center gap-3 py-2.5", readingRowClass(locale))}>
      <PiecePhoto image={image} size={60} off={off} />
      <div className={cn("min-w-0 flex-1 font-bk-body text-sm", readingTextClass(locale))}>
        <p className={cn("text-pretty text-[15px] font-bold leading-snug", off && "text-bk-ink-faint")}>
          {title}
          {unit && !off ? <>{" "}<bdi className="whitespace-nowrap tabular-nums">{lineQuantityText({ unit, unit_step, quantity }, locale)}</bdi></> : null}
        </p>
        {variant ? <p className="text-[13px] text-bk-ink-soft">{variant}</p> : null}
        {most === 0 ? (
          <p className="font-bold text-bk-danger">{resolveI18n(R.soldOut, locale)}</p>
        ) : (
          <p className={cn("font-bk-display font-bold tabular-nums", off && "text-bk-ink-faint")}>
            <Amount of={price * Math.max(quantity, 1)} locale={locale} />
          </p>
        )}
        {most > 0 && most < line.quantity ? (
          <p className="text-[13px] font-bold text-bk-danger">{resolveI18n(S.onlyLeft, locale).replace("{n}", () => qtyLabel({ sell_unit: unit, unit_step }, most, locale))}</p>
        ) : null}
      </div>
      {most === 0 ? null : <SoftStepper value={quantity} min={least} max={most} onChange={onChange} locale={locale} className="shrink-0" />}
    </li>
  );
}

function ForgetMe({ tenantId, onForgotten, locale }: { tenantId: string; onForgotten: () => void; locale: LocaleCode }) {
  const [state, setState] = useState<"ready" | "forgetting" | "failed">("ready");
  const say = useSay(locale);

  async function forget() {
    setState("forgetting");
    if (await forgetCustomer(tenantId)) onForgotten();
    else setState("failed");
  }

  return (
    <div className="-mb-3 mt-1 text-center font-bk-body text-[13px] text-bk-ink-soft">
      <p>
        {say(R.notYou)}{" "}
        <button
          type="button"
          onClick={() => void forget()}
          disabled={state === "forgetting"}
          className="min-h-11 rounded font-bold text-bk-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus disabled:opacity-50"
        >
          {/* The shopper's own words, to the app. */}
          {resolveI18n(R.forget, locale)}
        </button>
      </p>
      {state === "failed" ? <p role="alert" className="pb-2 font-bold text-bk-danger">{say(R.notForgotten)}</p> : null}
    </div>
  );
}
