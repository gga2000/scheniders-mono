import type { DeliveryQuote, LocaleCode } from "@scheniders/shared";
import { resolveI18n } from "@scheniders/shared";
import { cs, deliveryRangeText } from "@scheniders/sections/cart_checkout.strings";
import { readingTextClass } from "@scheniders/sections/helpers/reading";
import { cn } from "@scheniders/sections/helpers/utils";
import { Amount, OffLine, ReceiptLine, TotalLine } from "./receipt";
import { S } from "./strings";

/** What the pieces of a page come to as one order. */
export interface Bill {
  /** The shop's offers and the shopper's code. */
  off: number;
  /** The shop's sorry credit on the payer's number. */
  credit: number;
  /** Unknown until it is known where it goes, in a shop whose fees differ. */
  delivery: DeliveryQuote;
  /** The delivery is in it once it is known. */
  total: number;
}

/** What is added to the pieces, and taken off them. `delivery`: what the page calls it, or null to leave it out. */
export function BillLines({ bill: { off, credit, delivery: quote }, delivery, locale }: { bill: Bill; delivery: string | null; locale: LocaleCode }) {
  return (
    <>
      <OffLine name={resolveI18n(S.discount, locale)} of={off} locale={locale} />
      <OffLine name={cs("credit", locale)} of={credit} locale={locale} />
      {delivery === null ? null : (
        <ReceiptLine locale={locale} value={quote.known ? <Amount of={quote.fee_iqd} locale={locale} /> : <bdi>{deliveryRangeText(quote.range, locale)}</bdi>}>
          <p>{delivery}</p>
          {quote.known ? null : <p className={cn("text-[13px]", readingTextClass(locale))}>{cs("deliveryVaries", locale)}</p>}
        </ReceiptLine>
      )}
    </>
  );
}

/** `atDoor`: whoever reads it is the one who pays. */
export function BillTotal({ bill: { delivery, total }, atDoor, locale }: { bill: Bill; atDoor: boolean; locale: LocaleCode }) {
  return (
    <TotalLine
      locale={locale}
      total={total}
      atDoor={atDoor}
      beside={delivery.known ? null : <span className="text-[13px] font-normal text-bk-ink-soft">{cs("totalBeforeDelivery", locale)}</span>}
    />
  );
}
