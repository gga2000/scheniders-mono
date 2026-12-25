import type { DeliveryQuote, LocaleCode } from "@scheniders/shared";
import { resolveI18n } from "@scheniders/shared";
import { cs, deliveryRangeText } from "@scheniders/sections/cart_checkout.strings";
import { readingTextClass } from "@scheniders/sections/helpers/reading";
import { cn } from "@scheniders/sections/helpers/utils";
import { gw } from "./group-strings";
import { Amount, OffLine, ReceiptLine, TotalLine } from "./receipt";
import { S } from "./strings";

/** What everybody's pieces come to as one order. */
export interface GroupBill {
  /** The shop's offers and the shopper's code. */
  off: number;
  /** The shop's sorry credit on the payer's number. */
  credit: number;
  /** Unknown until it is known where it goes, in a shop whose fees differ. */
  delivery: DeliveryQuote;
  /** The delivery is in it once it is known. */
  total: number;
}

/** What is added to everybody's sums, and taken off them. */
export function BillLines({ bill: { off, credit, delivery }, locale }: { bill: GroupBill; locale: LocaleCode }) {
  return (
    <>
      <OffLine name={resolveI18n(S.discount, locale)} of={off} locale={locale} />
      <OffLine name={cs("credit", locale)} of={credit} locale={locale} />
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
