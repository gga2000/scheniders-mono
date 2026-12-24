import type { LookCardProps } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardAction } from "../shell/card-action";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { toTile } from "../shell/product-tile";

/** One square of a market leaflet: the thing, its yellow label, one tap to add. */
export function SellaCard({ product, locale, priority }: LookCardProps) {
  const t = toTile(product);
  return (
    <article className={cn("t4m-card", t.left === 0 && "t4m-gone")}>
      <div className="t4m-shot">
        {t.image && <Photo src={t.image} alt="" priority={priority} sizes="(max-width: 899px) 50vw, 16rem" className="object-contain" />}
      </div>
      <h3>
        <StoreLink href={t.href}>{t.name}</StoreLink>
      </h3>
      <div className="t4m-row">
        <Price price={t.price} compareAt={t.compareAt} locale={locale} className="t4m-label" />
        <CardAction product={product} tile={t} locale={locale} className="t4m-act" />
      </div>
    </article>
  );
}
