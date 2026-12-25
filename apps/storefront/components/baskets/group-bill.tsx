import type { DeliveryQuote, LocaleCode } from "@scheniders/shared";
import { resolveI18n } from "@scheniders/shared";
import { cs, deliveryRangeText } from "@scheniders/sections/cart_checkout.strings";
import { readingTextClass } from "@scheniders/sections/helpers/reading";
import { cn } from "@scheniders/sections/helpers/utils";
import { gw } from "./group-strings";
import { Amount, ReceiptLine, TotalLine } from "./receipt";
import { S } from "./strings";

/** What everybody's pieces come to as one order. */
export interface GroupBill {
  /** The shop's offers and the shopper's code. */
  off: number;
  /** Unknown until it is known where it goes, in a shop whose fees differ. */
  delivery: DeliveryQuote;
  /** The delivery is in it once it is known. */
  total: number;
}

/** What is added to everybody's sums, and taken off them. */
export function BillLines({ bill: { off, delivery }, locale }: { bill: GroupBill; locale: LocaleCode }) {
  return (
    <>
      {off > 0 ? (
        <ReceiptLine locale={locale} value={<bdi>−<Amount of={off} locale={locale} /></bdi>}>
          <p>{resolveI18n(S.discount, locale)}</p>
        </ReceiptLine>
      ) : null}
      <ReceiptLine locale={locale} value={delivery.known ? <Amount of={delivery.fee_iqd} locale={locale} /> : <bdi>{deliveryRangeText(delivery.range, locale)}</bdi>}>
        <p>{gw("delivery", locale)}</p>
        {delivery.known ? null : <p className={cn("text-[13px]", readingTextClass(locale))}>{cs("deliveryVaries", locale)}</p>}
      </ReceiptLine>
    </>
  );
}

/** `atDoor`: whoever reads it is the one who pays. */
export function BillTotal({ bill: { delivery, total }, atDoor, locale }: { bill: GroupBill; atDoor: boolean; locale: LocaleCode }) {
  return (
    <TotalLine
      locale={locale}
      total={total}
      atDoor={atDoor}
      beside={delivery.known ? null : <span className="text-[13px] font-normal text-bk-ink-soft">{cs("totalBeforeDelivery", locale)}</span>}
    />
  );
}
