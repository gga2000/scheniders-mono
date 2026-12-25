// A product inside one of these looks' own sections: its photo, its name
// and a big price, the whole tile a link to it. The photo always fills the
// tile in its own colours, whatever it was shot on.

import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../helpers/reading";
import { StoreLink } from "../../helpers/store-context";
import { cn, PRESSABLE } from "../../helpers/utils";
import { FillPhoto, LookPrice, type SlimProduct } from "../t3/shared";

export function SlimCard({
  p,
  locale,
  sizes,
  photoClassName,
  className,
}: {
  p: SlimProduct;
  locale: LocaleCode;
  sizes: string;
  photoClassName: string;
  className?: string;
}) {
  return (
    <StoreLink href={p.href} className={cn("group block", readsRtl(locale) ? "text-right" : "text-left", PRESSABLE, className)}>
      <span className={cn("relative block overflow-hidden bg-bk-surface-alt", photoClassName)}>
        {p.image && (
          <FillPhoto src={p.image} alt={p.name} sizes={sizes} className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none" />
        )}
      </span>
      <span className="mt-3 block font-semibold leading-snug text-pretty">{p.name}</span>
      <LookPrice product={{ price: p.price, compare_at_price: p.compare }} locale={locale} className="mt-1 font-bk-display text-[1.45rem] font-black leading-none" />
    </StoreLink>
  );
}
