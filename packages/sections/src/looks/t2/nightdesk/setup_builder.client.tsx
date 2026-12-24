"use client";

import { useState } from "react";
import { pixelContentsFromItems, type LocaleCode } from "@scheniders/shared";
import { useCart } from "../../../helpers/cart-store";
import { formatPieces, formatPrice, formatPriceParts } from "../../../helpers/format";
import { trackPixel } from "../../../helpers/pixels";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { T2Icon } from "../icons";
import { flow, t2String, type AddItem } from "../kit";
import { Pic } from "../pic";

export interface Part {
  key: string;
  label: string;
  options: (AddItem & { title: string })[];
}

const TEXT = {
  swap: { ar: "بدّل {part}", en: "Swap {part}", ku: "{part} بگۆڕە" },
  leave: { ar: "شيل {part}", en: "Leave out {part}", ku: "{part} لابە" },
  take: { ar: "رجّع {part}", en: "Put back {part}", ku: "{part} بگەڕێنەوە" },
  done: { ar: "صاروا بالسلة", en: "In your cart", ku: "لە سەبەتەدان" },
} as const;
const say = (k: keyof typeof TEXT, l: LocaleCode, part = "") => (TEXT[k][l] ?? TEXT[k].ar).replace("{part}", part);

export function SetupBuilderClient({ parts, heading, sub, cta, locale }: { parts: Part[]; heading: string; sub: string; cta: string; locale: LocaleCode }) {
  const [at, setAt] = useState<Record<string, number>>({});
  const [out, setOut] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState(false);
  const addItem = useCart((s) => s.addItem);
  const shown = parts.map((p) => ({ part: p, item: p.options[(at[p.key] ?? 0) % p.options.length], on: !out[p.key] }));
  const chosen = shown.filter((s) => s.on).map((s) => s.item);
  const total = formatPriceParts(chosen.reduce((sum, i) => sum + i.price, 0), locale);

  const addAll = () => {
    if (done || chosen.length === 0) return;
    for (const i of chosen) {
      addItem({
        product_id: i.id,
        variant_id: null,
        name: i.name,
        variant_name: null,
        price: i.price,
        quantity: 1,
        image_url: i.image_url,
        base_price: i.price,
        ...(i.price_tiers ? { price_tiers: i.price_tiers } : {}),
      });
    }
    trackPixel("AddToCart", pixelContentsFromItems(chosen.map((i) => ({ product_id: i.id, price: i.price, quantity: 1 }))));
    setDone(true);
  };

  return (
    <section id="setup" className={cn("scroll-mt-20 pt-14 lg:pt-24", flow(locale))}>
      <div className="mx-auto max-w-[96rem] lg:px-10">
        <div className="mb-6 flex gap-4 px-5 lg:mb-10 lg:px-0">
          <span aria-hidden="true" className="nd-beam nd-grow w-[3px] shrink-0 rounded-full" />
          <div>
            <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[42px] font-bold leading-[1.2] text-bk-ink lg:text-[72px]">
              {heading}
            </h2>
            {sub && (
              <p data-i18n-field="subheading_i18n" className="font-bk-body text-[15px] text-bk-ink-soft lg:text-lg">
                {sub}
              </p>
            )}
          </div>
        </div>
        <ul className={cn("grid grid-cols-2 gap-[3px]", parts.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
          {shown.map(({ part, item, on }, i) => (
            <li key={part.key} className={cn("relative aspect-square overflow-hidden bg-bk-surface-alt lg:aspect-[4/3]", i === parts.length - 1 && parts.length % 2 === 1 && "col-span-2 aspect-[2/1] lg:col-span-1 lg:aspect-[4/3]")}>
              <div key={item.id} className={cn("absolute inset-0 transition-[filter,opacity] duration-500 motion-reduce:transition-none motion-safe:animate-[nd-on_.7s_linear_both]", !on && "opacity-25 grayscale")}>
                <Pic src={item.image_url} alt={item.title} mode="fill" sizes="(max-width:1024px) 50vw, 33vw" />
              </div>
              <div className="nd-shade absolute inset-0" aria-hidden="true" />
              {part.options.length > 1 && (
                <button
                  type="button"
                  disabled={!on}
                  onClick={() => {
                    setAt((s) => ({ ...s, [part.key]: ((s[part.key] ?? 0) + 1) % part.options.length }));
                    setDone(false);
                  }}
                  aria-label={say("swap", locale, part.label)}
                  className="absolute inset-0 grid justify-items-end p-3 text-bk-ink disabled:hidden"
                >
                  <span className="grid h-11 w-11 place-items-center bg-bk-surface/50 backdrop-blur-sm">
                    <T2Icon name="swap" />
                  </span>
                </button>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5 pe-14 lg:p-6 lg:pe-16">
                <p className="font-bk-display text-[24px] font-bold leading-[1.25] text-bk-ink lg:text-[36px]">{part.label}</p>
                <p className="truncate font-bk-body text-[12.5px] text-bk-ink-soft lg:text-[15px]">{item.title}</p>
                <p className={cn("font-bk-display text-[16px] font-semibold tabular-nums text-bk-ink", !on && "line-through opacity-50")}>
                  <bdi>{formatPrice(item.price, locale)}</bdi>
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={say(on ? "leave" : "take", locale, part.label)}
                onClick={() => {
                  setOut((s) => ({ ...s, [part.key]: on }));
                  setDone(false);
                }}
                className="absolute bottom-0 end-0 grid h-14 w-14 place-items-center"
              >
                <span className={cn("grid h-7 w-7 place-items-center transition-colors motion-reduce:transition-none", on ? "bg-bk-primary text-bk-on-primary" : "border-2 border-bk-ink/60 text-bk-ink")}>
                  <T2Icon name={on ? "check" : "plus"} className="h-4 w-4" />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-4 bg-bk-surface-alt p-4 ps-5 lg:p-8">
          <p aria-live="polite" className="min-w-0">
            <span className="block font-bk-body text-[13px] text-bk-ink-soft">{formatPieces(chosen.length, locale)}</span>
            <span className="whitespace-nowrap font-bk-display text-[27px] font-bold leading-tight tabular-nums text-bk-ink lg:text-[52px]">
              <bdi>{total.amount}</bdi> <span className="font-bk-body text-[12px] font-normal text-bk-ink-soft">{total.currency}</span>
            </span>
          </p>
          {done ? (
            <StoreLink href="/cart" className="inline-flex min-h-14 shrink-0 items-center gap-2 border-2 border-bk-primary px-5 font-bk-body text-[16px] font-bold text-bk-ink">
              <T2Icon name="check" className="h-4 w-4 text-bk-primary" />
              {say("done", locale)}
            </StoreLink>
          ) : (
            <button
              type="button"
              onClick={addAll}
              disabled={chosen.length === 0}
              aria-label={`${cta} (${t2String("cart", locale)})`}
              className="inline-flex min-h-14 shrink-0 items-center bg-bk-primary px-6 font-bk-body text-[16px] font-bold text-bk-on-primary transition-transform duration-bk-fast active:scale-[0.98] disabled:opacity-40 motion-reduce:transition-none"
            >
              {cta}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
