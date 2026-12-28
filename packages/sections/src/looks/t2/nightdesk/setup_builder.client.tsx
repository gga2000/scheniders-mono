"use client";

import { useState } from "react";
import { pixelContentsFromItems, type LocaleCode } from "@scheniders/shared";
import { useCart } from "../../../helpers/cart-store";
import { formatPieces, formatPriceParts } from "../../../helpers/format";
import { trackPixel } from "../../../helpers/pixels";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { T2Icon } from "../icons";
import { flow, markRoom, t2String, type AddItem } from "../kit";
import { isCutOut, Pic } from "../pic";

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
/** What a part's photo takes of the screen. */
const SIZES = "(max-width:1024px) 50vw, 24vw";
const say = (k: keyof typeof TEXT, l: LocaleCode, part = "") => (TEXT[k][l] ?? TEXT[k].ar).replace("{part}", part);

/** What the set costs, and the one button that adds it. */
function SetTotal({ count, total, done, onAdd, cta, locale, className }: { count: number; total: { amount: string; currency: string }; done: boolean; onAdd: () => void; cta: string; locale: LocaleCode; className: string }) {
  const button = "inline-flex min-h-14 shrink-0 items-center justify-center gap-2 px-6 font-bk-body text-[16px] font-bold lg:min-h-[68px] lg:text-[20px]";
  return (
    <div className={className}>
      <p aria-live="polite" className="min-w-0">
        <span className="block font-bk-body text-[13px] text-bk-ink-soft lg:text-[16px]">{formatPieces(count, locale)}</span>
        <span className="whitespace-nowrap font-bk-display text-[27px] font-bold leading-tight tabular-nums text-bk-ink lg:text-[56px]">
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
  const [at, setAt] = useState<Record<string, number>>({});
  const [out, setOut] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState(false);
  const addItem = useCart((s) => s.addItem);
  const shown = parts.map((p) => ({ part: p, item: p.options[(at[p.key] ?? 0) % p.options.length], on: !out[p.key] }));
  const chosen = shown.filter((s) => s.on).map((s) => s.item);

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

  const bill = { count: chosen.length, total: formatPriceParts(chosen.reduce((sum, i) => sum + i.price, 0), locale), done, onAdd: addAll, cta, locale };
  const lit = parts.length === 0 ? 1 : chosen.length / parts.length;

  return (
    <section id="setup" className={cn("scroll-mt-20 pt-14 lg:pt-24", flow(locale))}>
      <div className="mx-auto max-w-[96rem] lg:grid lg:grid-cols-[minmax(320px,1fr)_2.3fr] lg:gap-10 lg:px-10">
        <div className="lg:sticky lg:top-24 lg:flex lg:h-fit lg:flex-col">
          <div className="mb-6 flex gap-4 px-5 lg:mb-8 lg:px-0">
            {/* The room's light: it dims as parts leave the desk. */}
            <span aria-hidden="true" className="nd-beam nd-grow w-[3px] shrink-0 rounded-full transition-opacity duration-500 motion-reduce:transition-none" style={{ opacity: 0.15 + 0.85 * lit }} />
            <div>
              <h2 data-i18n-field="heading_i18n" className={cn("text-balance font-bk-display text-[42px] font-bold leading-[1.2] text-bk-ink lg:text-[64px]", markRoom(locale))}>
                {heading}
              </h2>
              {sub && (
                <p data-i18n-field="subheading_i18n" className="font-bk-body text-[15px] text-bk-ink-soft lg:text-lg">
                  {sub}
                </p>
              )}
            </div>
          </div>
          <div className="hidden lg:block">
            <ul aria-hidden="true" className="border-t border-bk-ink/20">
              {shown.map(({ part, item, on }) => (
                <li key={part.key} className={cn("flex items-baseline justify-between gap-4 border-b border-bk-ink/20 py-2.5 transition-opacity duration-300 motion-reduce:transition-none", !on && "opacity-35")}>
                  <span className={cn("font-bk-body text-[16px] font-medium text-bk-ink", !on && "line-through")}>{part.label}</span>
                  <bdi className="font-bk-display text-[18px] font-semibold tabular-nums text-bk-ink">{formatPriceParts(item.price, locale).amount}</bdi>
                </li>
              ))}
            </ul>
            <SetTotal {...bill} className="mt-6 grid gap-5" />
          </div>
        </div>
        {/* On a phone the total stays in reach while the parts scroll by, and never covers the line above them. */}
        <div className="lg:contents">
          <ul className={cn("grid grid-cols-2 gap-[3px]", parts.length === 2 || parts.length === 4 ? "lg:grid-cols-2" : "lg:grid-cols-3")}>
            {shown.map(({ part, item, on }, i) => {
              // Our own photos were taken in the dark and carry the words; a shop's own stands over them.
              const own = !isCutOut(item.image_url);
              // A product with no kind above it is the part, and says its name once.
              const itself = part.label === item.title;
              return (
                <li key={part.key} className={cn("relative flex flex-col overflow-hidden bg-bk-surface-alt", i === parts.length - 1 && parts.length % 2 === 1 && "col-span-2 lg:col-span-1")}>
                  <div key={item.id} className={cn("relative aspect-[6/5] shrink-0 overflow-hidden transition-[filter,opacity] duration-500 motion-reduce:transition-none motion-safe:animate-[nd-on_.7s_linear_both]", own ? "lg:aspect-square" : "lg:aspect-[8/9]", !on && "opacity-25 grayscale")}>
                    {own && item.image_url ? (
                      <WholePhoto src={item.image_url} alt={item.title} sizes={SIZES} crop={0.12} />
                    ) : (
                      <Pic src={item.image_url} alt={item.title} mode="fill" sizes={SIZES} />
                    )}
                  </div>
                  {part.options.length > 1 && (
                    <button
                      type="button"
                      disabled={!on}
                      onClick={() => {
                        setAt((s) => ({ ...s, [part.key]: ((s[part.key] ?? 0) + 1) % part.options.length }));
                        setDone(false);
                      }}
                      aria-label={say("swap", locale, part.label)}
                      className="absolute inset-0 z-[1] grid justify-items-end p-3 text-bk-ink disabled:hidden"
                    >
                      <span className={cn("grid h-11 w-11 place-items-center", own ? "bg-bk-surface" : "bg-bk-surface/50 backdrop-blur-sm")}>
                        <T2Icon name="swap" />
                      </span>
                    </button>
                  )}
                  {!own && <span aria-hidden="true" className="nd-shade absolute inset-0 hidden lg:block" />}
                  <div className={cn("pointer-events-none relative flex flex-1 flex-col px-3.5 pb-4 pt-3 lg:p-5", !own && "lg:absolute lg:inset-x-0 lg:bottom-0")}>
                    <p className={cn("font-bk-display font-bold text-bk-ink", itself ? "mb-1.5 line-clamp-2 text-[17px] leading-[1.5] lg:mb-0 lg:me-10 lg:text-[21px]" : "pe-10 text-[23px] leading-[1.3] lg:text-[30px]")}>{part.label}</p>
                    {!itself && <p className="truncate font-bk-body text-[12.5px] text-bk-ink-soft lg:me-10 lg:text-[14px] lg:text-bk-ink">{item.title}</p>}
                    <p className={cn("mt-auto whitespace-nowrap pe-9 font-bk-display text-[16px] font-semibold tabular-nums text-bk-ink lg:hidden", !on && "line-through opacity-50")}>
                      <bdi>{formatPriceParts(item.price, locale).amount}</bdi>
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
                    className={cn("absolute bottom-0 end-0 z-[2] flex items-end justify-end p-3.5 lg:p-5", part.options.length > 1 ? "h-1/2 w-1/2" : "inset-0")}
                  >
                    <span className={cn("grid h-7 w-7 place-items-center transition-colors motion-reduce:transition-none lg:h-8 lg:w-8", on ? "bg-bk-primary text-bk-on-primary" : "border-2 border-bk-ink/60 text-bk-ink")}>
                      <T2Icon name={on ? "check" : "plus"} className="h-4 w-4" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <SetTotal {...bill} className="sticky bottom-0 z-10 flex items-center justify-between gap-4 border-t-2 border-bk-primary-text bg-bk-surface-alt p-4 pb-[max(1rem,env(safe-area-inset-bottom))] ps-5 lg:hidden" />
        </div>
      </div>
    </section>
  );
}
