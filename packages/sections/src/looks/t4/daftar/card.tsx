import type { LookCardProps } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardAction } from "../shell/card-action";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { toTile } from "../shell/product-tile";

/** A ruled index card with the photo taped on it. */
export function DaftarCard({ product, locale, priority }: LookCardProps) {
  const t = toTile(product);
  return (
    <article className={cn("t4n-card", t.left === 0 && "t4n-gone")}>
      <span className="t4n-tape" aria-hidden="true" />
      <div className="t4n-shot">
        {t.image && <Photo src={t.image} alt="" priority={priority} sizes="(max-width: 899px) 45vw, 22vw" />}
      </div>
      <h3 className="t4n-name">
        <StoreLink href={t.href}>{t.name}</StoreLink>
      </h3>
      <div className="t4n-row">
        <Price price={t.price} compareAt={t.compareAt} locale={locale} className="t4n-price" />
        <CardAction product={product} tile={t} locale={locale} className="t4n-act" />
      </div>
    </article>
  );
}
