import type { LookCardProps } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardAction } from "../shell/card-action";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { toTile } from "../shell/product-tile";

/** A tall photo with the price on a gift tag that hangs from its edge. */
export function WardaCard({ product, locale, priority }: LookCardProps) {
  const t = toTile(product);
  return (
    <article className={cn("t4w-card", t.left === 0 && "t4w-gone")}>
      <div className="t4w-shot">
        {t.image && <Photo src={t.image} alt="" priority={priority} sizes="(max-width: 899px) 50vw, 25vw" />}
        <CardClip product={product} locale={locale} side="start" />
        <div className="t4w-tag">
          <Price price={t.price} compareAt={t.compareAt} locale={locale} />
        </div>
        <CardAction product={product} tile={t} locale={locale} className="t4w-act" />
      </div>
      <h3 className="t4w-name">
        <StoreLink href={t.href}>{t.name}</StoreLink>
      </h3>
    </article>
  );
}
