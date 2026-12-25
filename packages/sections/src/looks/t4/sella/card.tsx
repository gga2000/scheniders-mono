import type { LookCardProps } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardAction } from "../shell/card-action";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { toTile } from "../shell/product-tile";

/** A thing on the counter: its photo, one tap to add it, and its price. */
export function SellaCard({ product, locale, priority }: LookCardProps) {
  const t = toTile(product);
  return (
    <article className={cn("t4m-card", t.left === 0 && "t4m-gone")}>
      <div className="t4m-shot">
        {t.image && <Photo src={t.image} alt="" priority={priority} sizes="(max-width: 899px) 46vw, 18rem" />}
        <CardClip product={product} locale={locale} />
        <CardAction product={product} tile={t} locale={locale} className="t4m-act" />
      </div>
      <h3>
        <StoreLink href={t.href}>{t.name}</StoreLink>
      </h3>
      <Price price={t.price} compareAt={t.compareAt} locale={locale} className="t4m-price" />
    </article>
  );
}
