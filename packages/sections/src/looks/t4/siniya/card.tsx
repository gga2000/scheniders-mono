import type { LookCardProps } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardAction } from "../shell/card-action";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { toTile } from "../shell/product-tile";

/** A plate seen from above with the price on a paper flag stuck in it. */
export function SiniyaCard({ product, locale, priority }: LookCardProps) {
  const t = toTile(product);
  return (
    <article className={cn("t4s t4s-card relative", !readsRtl(locale) && "t4s-ltr", t.left === 0 && "t4s-gone")}>
      <div className="t4s-plate">
        <div className="t4s-disc">
          {t.image && <Photo src={t.image} alt="" priority={priority} sizes="(max-width: 899px) 50vw, 25vw" />}
          <CardClip product={product} locale={locale} side="start" />
        </div>
        <div className="t4s-mast">
          <div className="t4s-flag">
            <Price price={t.price} compareAt={t.compareAt} locale={locale} />
          </div>
        </div>
        <CardAction product={product} tile={t} locale={locale} className="t4s-act" />
      </div>
      <h3 className="t4s-name">
        <StoreLink href={t.href}>{t.name}</StoreLink>
      </h3>
    </article>
  );
}
