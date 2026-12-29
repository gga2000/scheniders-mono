import { pieceSizeLine } from "@scheniders/shared";
import type { LookCardProps } from "../../types";
import { chromeString } from "../../../helpers/chrome-strings";
import { CardClip } from "../../../helpers/clip-mark";
import { souqString } from "../../../helpers/souq-strings";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { Price } from "../shell/price";
import { ProductPhoto } from "../shell/product-photo";
import { toTile } from "../shell/product-tile";

/** A piece on the wall: the photo touches its neighbours, the words sit
 *  under it on the same wall. Its size is said only when the shop gave it. */
export function DarCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const t = toTile(product);
  const low = lowStockThreshold != null && t.left > 0 && t.left <= lowStockThreshold;
  return (
    <StoreLink href={t.href} className={cn("t4d-card", t.left === 0 && "t4d-gone")}>
      <div className="t4d-shot">
        <ProductPhoto of={t} alt={t.name} priority={priority} sizes="(max-width: 899px) 100vw, 50vw" />
        <CardClip product={product} locale={locale} />
        {(t.left === 0 || low) && (
          <span className="t4d-note">
            {t.left === 0 ? chromeString("sold_out", locale) : souqString("left", locale, { count: t.left })}
          </span>
        )}
      </div>
      <div className="t4d-tag">
        <h3>{t.name}</h3>
        {product.dimensions && <span className="t4d-dims">{pieceSizeLine(product.dimensions, locale)}</span>}
        <Price price={t.price} compareAt={t.compareAt} locale={locale} />
      </div>
    </StoreLink>
  );
}
