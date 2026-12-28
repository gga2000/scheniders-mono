"use client";

// The bar under the knob, as a music player shows its song: the product that
// is this loud, its price, and the way to have it.

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, type SlimProduct } from "../../t3/shared";
import { Name } from "../name";
import { say } from "../say";
import { useAddProducts } from "../../t3/use-add";

/** Beside the knob of a small computer there is less room than on a phone:
 *  the picture and the button give way, never the price. */
export const PLAYING_CSS = `
.play{container-type:inline-size}
@container (max-width:21rem){.play-photo{width:3.4rem;height:3.4rem}.play-price{font-size:1.3rem}.play-round{width:2.75rem;height:2.75rem}}
.play-in{animation:play-in 380ms cubic-bezier(.2,.9,.25,1) backwards}
@keyframes play-in{from{opacity:0;translate:0 .7rem}}
@media (prefers-reduced-motion:reduce){.play-in{animation:none}}
`;

export function NowPlaying({ product: p, button, locale, className }: { product: SlimProduct | null; button: { label: string; href: string } | null; locale: LocaleCode; className?: string }) {
  const add = useAddProducts();
  const [added, setAdded] = useState(false);
  const rtl = readsRtl(locale);
  const box = cn("flex min-h-[4.9rem] items-center rounded-[1.6rem] bg-bk-primary text-bk-on-primary shadow-[0_14px_40px_rgb(50_0_0/.45)]", rtl && "[direction:rtl]", className);
  const round = cn("play-round flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-bk-surface text-bk-ink", PRESSABLE);
  if (!p) {
    return button ? (
      <StoreLink href={button.href} className={cn(box, "justify-between px-6 text-lg font-bold", PRESSABLE)}>
        {button.label}
        <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
      </StoreLink>
    ) : null;
  }
  return (
    <div className={cn(box, "play gap-3 p-2 lg:p-2.5")}>
      <style href="bk-now-playing" precedence="bk-sections">{PLAYING_CSS}</style>
      <StoreLink href={p.href} className="play-in flex min-w-0 flex-1 items-center gap-3">
        <span className="play-photo relative h-[3.9rem] w-[3.9rem] shrink-0 overflow-hidden rounded-[1.1rem] bg-bk-surface-alt lg:h-[5.4rem] lg:w-[5.4rem]">{p.image && <FillPhoto src={p.image} sizes="110px" />}</span>
        <span className="min-w-0 flex-1 text-start">
          <Name locale={locale} className="text-[.95rem] font-semibold leading-snug lg:[--lines:2] lg:text-base lg:leading-snug">{p.name}</Name>
          <LookPrice product={{ price: p.price, compare_at_price: p.compare }} locale={locale} className="play-price font-bk-display text-[1.45rem] font-black leading-tight lg:text-[1.7rem]" />
        </span>
      </StoreLink>
      {p.quick ? (
        <button
          type="button"
          aria-label={added ? say(locale, "صار بالسلة", "In the bag", "لە سەبەتەدایە") : say(locale, `ضيف ${p.name}`, `Add ${p.name}`, `${p.name} زیاد بکە`)}
          className={round}
          onClick={() => {
            add([p]);
            setAdded(true);
          }}
        >
          <MaterialIcon name={added ? "check" : "add"} className="text-2xl" />
        </button>
      ) : (
        <StoreLink href={p.href} aria-label={p.name} className={round}>
          <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
        </StoreLink>
      )}
    </div>
  );
}
