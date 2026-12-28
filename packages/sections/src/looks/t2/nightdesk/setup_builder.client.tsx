"use client";

import { useState, type CSSProperties } from "react";
import { pixelContentsFromItems, type LocaleCode } from "@scheniders/shared";
import { useCart, useCartHydrated } from "../../../helpers/cart-store";
import { formatPieces, formatPriceParts } from "../../../helpers/format";
import { nameWidth } from "../../../helpers/name-width";
import { trackPixel } from "../../../helpers/pixels";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { T2Icon } from "../icons";
import { flow, markRoom, t2String } from "../kit";
import { isCutOut, PhotoLink, Pic } from "../pic";
import type { PartItem } from "./parts";

export interface Part {
  key: string;
  label: string;
  /** The field its name is written in, for the store editor. */
  field?: string;
  options: PartItem[];
}

const TEXT = {
  swap: { ar: "بدّل {part}", en: "Swap {part}", ku: "{part} بگۆڕە" },
  leave: { ar: "شيل {part}", en: "Leave out {part}", ku: "{part} لابە" },
  take: { ar: "رجّع {part}", en: "Put back {part}", ku: "{part} بگەڕێنەوە" },
  done: { ar: "صاروا بالسلة", en: "In your cart", ku: "لە سەبەتەدان" },
} as const;
/** What a part's photo takes of the screen: the first of three or more is large (css.ts). */
const LARGE = "(max-width:1023px) 100vw, 40vw";
const SMALL = "(max-width:1023px) 50vw, 20vw";
/** What the shopper swapped and left out, by the part's key. They open a part to
 *  read about it, and find their desk as they left it. */
const desk: { at: Record<string, number>; out: Record<string, boolean> } = { at: {}, out: {} };
const say = (k: keyof typeof TEXT, l: LocaleCode, part = "") => (TEXT[k][l] ?? TEXT[k].ar).replace("{part}", part);

/** What the set costs under its line of light, which goes down with every part
 *  that leaves, and the one button that adds it. */
function SetTotal({ count, lit, total, done, onAdd, cta, locale, className }: { count: number; lit: number; total: { amount: string; currency: string }; done: boolean; onAdd: () => void; cta: string; locale: LocaleCode; className: string }) {
  const button = "inline-flex min-h-14 min-w-0 items-center justify-center gap-2 text-balance px-4 py-1.5 text-center font-bk-body text-[16px] font-bold leading-[1.35] sm:px-6 lg:min-h-[68px] lg:text-[20px]";
  return (
    <div className={className}>
      <span aria-hidden="true" className="nd-beam absolute inset-x-0 top-0 h-[2px] transition-opacity duration-500 motion-reduce:transition-none" style={{ opacity: Math.max(0.15, lit) }} />
      <p aria-live="polite" className="shrink-0 lg:min-w-0 lg:[container-type:inline-size]">
        <span className="block font-bk-body text-[13px] text-bk-ink-soft lg:text-[16px]">{formatPieces(count, locale)}</span>
        <span className="nd-sum whitespace-nowrap font-bk-display font-bold leading-tight tabular-nums text-bk-ink" style={{ "--ems": nameWidth(total.amount), "--unit": nameWidth(total.currency) } as CSSProperties}>
          <bdi>{total.amount}</bdi> <span className="font-bk-body text-[12px] font-normal text-bk-ink-soft lg:text-[15px]">{total.currency}</span>
        </span>
      </p>
      {done ? (
        <StoreLink href="/cart" className={cn(button, "border-2 border-bk-primary-text text-bk-ink")}>
          <T2Icon name="check" className="h-4 w-4 text-bk-primary-text" />
          {say("done", locale)}
        </StoreLink>
      ) : (
        <button
          type="button"
          onClick={onAdd}
          disabled={count === 0}
          aria-label={`${cta} (${t2String("cart", locale)})`}
          className={cn(button, "bg-bk-primary text-bk-on-primary transition-transform duration-bk-fast active:scale-[0.98] disabled:opacity-40 motion-reduce:transition-none")}
        >
          <span data-i18n-field="cta_label_i18n">{cta}</span>
        </button>
      )}
    </div>
  );
}

export function SetupBuilderClient({ parts, heading, sub, cta, locale }: { parts: Part[]; heading: string; sub: string; cta: string; locale: LocaleCode }) {
  const [at, setAt] = useState(desk.at);
  const [out, setOut] = useState(desk.out);
  const hydrated = useCartHydrated();
  const inCart = useCart((s) => s.items);
  const addItem = useCart((s) => s.addItem);
  const shown = parts.map((p) => ({ part: p, item: p.options[(at[p.key] ?? 0) % p.options.length], on: !out[p.key] }));
  const chosen = shown.filter((s) => s.on).map((s) => s.item);
  // Pressed again after a swap, the button adds what is new and nothing twice.
  const missing = chosen.filter((i) => !inCart.some((c) => c.product_id === i.id));
  const done = hydrated && chosen.length > 0 && missing.length === 0;

  const addAll = () => {
    for (const i of missing) {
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
    trackPixel("AddToCart", pixelContentsFromItems(missing.map((i) => ({ product_id: i.id, price: i.price, quantity: 1 }))));
  };
  const swap = (part: Part) => setAt((desk.at = { ...at, [part.key]: ((at[part.key] ?? 0) + 1) % part.options.length }));
  const leave = (part: Part, gone: boolean) => setOut((desk.out = { ...out, [part.key]: gone }));

  const bill = { count: chosen.length, lit: chosen.length / parts.length, total: formatPriceParts(chosen.reduce((sum, i) => sum + i.price, 0), locale), done, onAdd: addAll, cta, locale };

  return (
    <section id="setup" className={cn("scroll-mt-10 pt-14 lg:scroll-mt-6 lg:pt-24", flow(locale))}>
      <div className="mx-auto max-w-[96rem] lg:grid lg:grid-cols-[minmax(320px,1fr)_2.3fr] lg:gap-10 lg:px-10">
        <div className="lg:sticky lg:top-24 lg:flex lg:h-fit lg:flex-col">
          <div className="mb-6 px-4 lg:mb-8 lg:px-0">
            <h2 data-i18n-field="heading_i18n" className={cn("text-balance font-bk-display text-[42px] font-bold leading-[1.2] text-bk-ink lg:text-[64px]", markRoom(locale))}>
              {heading}
            </h2>
            {sub && (
              <p data-i18n-field="subheading_i18n" className="text-balance font-bk-body text-[15px] text-bk-ink-soft lg:text-lg">
                {sub}
              </p>
            )}
          </div>
          <div className="hidden lg:block">
            <ul aria-hidden="true" className="border-t border-bk-ink/20">
              {shown.map(({ part, item, on }) => (
                <li key={part.key} className={cn("flex items-baseline justify-between gap-4 border-b border-bk-ink/20 py-2.5 transition-opacity duration-300 motion-reduce:transition-none", !on && "opacity-35")}>
                  <span data-i18n-field={part.field} className={cn("font-bk-body text-[16px] font-medium text-bk-ink", !on && "line-through")}>
                    {part.label}
                  </span>
                  <bdi className="font-bk-display text-[18px] font-semibold tabular-nums text-bk-ink">{formatPriceParts(item.price, locale).amount}</bdi>
                </li>
              ))}
            </ul>
            <SetTotal {...bill} className="relative -mt-px grid gap-5 pt-6" />
          </div>
        </div>
        {/* On a phone the total stays in reach while the parts scroll by, and never covers the line above them. */}
        <div className="lg:contents">
          <ul data-parts={parts.length} className="nd-set grid gap-[3px]" style={{ "--to": readsRtl(locale) ? "left" : "right" } as CSSProperties}>
            {shown.map(({ part, item, on }, i) => {
              const own = !isCutOut(item.image_url);
              const sizes = i === 0 && parts.length > 2 ? LARGE : SMALL;
              // A product with no kind above it is the part, and says its name once.
              const itself = part.label === item.title;
              return (
                <li key={part.key} data-own={own || undefined} className="nd-part relative flex min-w-0 flex-col overflow-hidden bg-bk-surface-alt">
                  <div className="nd-shot relative shrink-0">
                    <div key={item.id} className={cn("absolute inset-0 overflow-hidden transition-[filter,opacity] duration-500 motion-reduce:transition-none motion-safe:animate-[nd-on_.7s_linear_both]", !own && "nd-hue", !on && "opacity-25 grayscale")}>
                      {own && item.image_url ? (
                        <WholePhoto src={item.image_url} alt={item.title} sizes={sizes} crop={0.12} />
                      ) : (
                        <Pic src={item.image_url} alt={item.title} mode="fill" sizes={sizes} />
                      )}
                    </div>
                    {part.options.length > 1 ? (
                      <button type="button" disabled={!on} onClick={() => swap(part)} aria-label={say("swap", locale, part.label)} className="absolute inset-0 grid justify-items-end p-4 text-bk-ink disabled:hidden lg:p-3">
                        <span className={cn("grid h-11 w-11 place-items-center", own ? "bg-bk-surface" : "bg-bk-surface/50 backdrop-blur-sm")}>
                          <T2Icon name="swap" />
                        </span>
                      </button>
                    ) : (
                      <PhotoLink href={item.href} />
                    )}
                  </div>
                  <div className="nd-says relative flex min-w-0 flex-1 flex-col px-4 pb-4 pt-3 [container-type:inline-size]">
                    {/* Over the link that fills the panel, so that the store editor can type on it. */}
                    {!itself && (
                      <p data-i18n-field={part.field} className="nd-kind pointer-events-none relative z-[1] font-bk-display font-bold leading-[1.3] text-bk-ink">
                        {part.label}
                      </p>
                    )}
                    <StoreLink
                      href={item.href}
                      className={cn("after:absolute after:inset-0 after:content-['']", itself ? "nd-itself mb-1.5 line-clamp-2 text-balance font-bk-display font-bold leading-[1.5] text-bk-ink" : "line-clamp-1 font-bk-body text-[length:max(12.5px,3.4cqi)] leading-[1.55] text-bk-ink-soft lg:me-9 lg:text-[14px]")}
                    >
                      {item.title}
                    </StoreLink>
                    <p className={cn("nd-costs mt-auto whitespace-nowrap pe-9 font-bk-display font-semibold tabular-nums text-bk-ink lg:hidden", !on && "line-through opacity-50")}>
                      <bdi>{formatPriceParts(item.price, locale).amount}</bdi>
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={say(on ? "leave" : "take", locale, part.label)}
                    onClick={() => leave(part, on)}
                    className="absolute bottom-0 end-0 flex h-[76px] w-[76px] items-end justify-end p-4"
                  >
                    <span className={cn("nd-tick grid h-7 w-7 place-items-center transition-colors motion-reduce:transition-none", on ? "bg-bk-primary text-bk-on-primary" : "border-2 border-bk-ink/60 text-bk-ink")}>
                      <T2Icon name={on ? "check" : "plus"} className="h-4 w-4" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <SetTotal {...bill} className="sticky bottom-0 z-10 flex items-center justify-between gap-4 bg-bk-surface-alt p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden" />
        </div>
      </div>
    </section>
  );
}
