import type { LocaleCode } from "@scheniders/shared";
import { discountPercent, formatPriceParts } from "../../../helpers/format";

/** The price, its currency smaller, with the old price struck through only
 *  when it really is higher. */
export function Price({
  price,
  compareAt,
  locale,
  className,
}: {
  price: number;
  compareAt?: number | null;
  locale: LocaleCode;
  className?: string;
}) {
  const now = formatPriceParts(price, locale);
  const was = compareAt != null && discountPercent(price, compareAt) !== null ? formatPriceParts(compareAt, locale) : null;
  return (
    <span className={className} data-t4-price>
      <bdi className="tabular-nums">
        {now.amount} <small>{now.currency}</small>
      </bdi>
      {was && (
        <s>
          <bdi className="tabular-nums">{was.amount}</bdi>
        </s>
      )}
    </span>
  );
}
