import type { LookCardProps } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardAction } from "../shell/card-action";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { toTile } from "../shell/product-tile";

/** A thing from the shop: its photo with the add button on it, its name and
 *  its price. */
export function DaftarCard({ product, locale, priority }: LookCardProps) {
  const t = toTile(product);
  return (
    <article className={cn("t4n-card", t.left === 0 && "t4n-gone")}>
      <div className="t4n-shot">
        {t.image && <Photo src={t.image} alt="" priority={priority} sizes="(max-width: 899px) 62vw, 24rem" />}
        <CardClip product={product} locale={locale} side="start" />
      </div>
      <h3>
        <StoreLink href={t.href}>{t.name}</StoreLink>
      </h3>
      <Price price={t.price} compareAt={t.compareAt} locale={locale} className="t4n-price" />
      <CardAction product={product} tile={t} locale={locale} className="t4n-act" />
    </article>
  );
}
