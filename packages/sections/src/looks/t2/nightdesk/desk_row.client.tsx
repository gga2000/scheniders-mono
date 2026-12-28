"use client";

import { useMemo, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { useCart, useCartHydrated } from "../../../helpers/cart-store";
import { formatPieces, formatPriceParts } from "../../../helpers/format";
import { nameWidth } from "../../../helpers/name-width";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { buzz } from "../../t5/press";
import { useAdd } from "../add.client";
import { T2Icon } from "../icons";
import { flow, t2String } from "../kit";
import { isCutOut, OWN_BOX, Pic } from "../pic";
import type { PartItem } from "./parts";

export interface DeskPart extends PartItem {
  href: string;
}

const IN_CART = { ar: "بالسلة {pieces}", en: "{pieces} in the cart", ku: "{pieces} لە سەبەتەدا" };
const SHOWN = 3;
/** What a part's photo takes of the screen. */
const SIZES = "(max-width:1023px) 31vw, 12vw";
/** A price stands beside its plus in one line, whatever it counts. */
const PRICE_SIZE = "min(17px,calc((100cqw - 44px)/var(--ems)))";

/** The parts to show: what the cart has already makes room for the next one, and
 *  comes back, lit, when the shop has no more. */
function stillMissing(parts: readonly DeskPart[]): DeskPart[] {
  const { items } = useCart.getState();
  const has = (part: DeskPart) => items.some((i) => i.product_id === part.id);
  return [...parts.filter((part) => !has(part)), ...parts.filter(has)];
}

/** One part: its photo and name open it, the price under them puts it in the
 *  cart, and once more takes it out. */
function Part({ part, locale }: { part: DeskPart; locale: LocaleCode }) {
  const { qty, add, less } = useAdd(part);
  const on = qty > 0;
  const own = !isCutOut(part.image_url);
  return (
    <li className="flex min-w-0 flex-col [container-type:inline-size]">
      <StoreLink href={part.href} className="group flex flex-1 flex-col">
        <span key={on ? "on" : "off"} className={cn("relative block overflow-hidden", own ? OWN_BOX : "nd-hue aspect-square", on && "motion-safe:animate-[nd-on_.7s_linear_both]")}>
          {own && part.image_url ? <WholePhoto src={part.image_url} alt="" sizes={SIZES} crop={0.12} /> : <Pic src={part.image_url} alt="" mode="fill" sizes={SIZES} />}
        </span>
        <span aria-hidden="true" className={cn("nd-beam h-[3px] transition-opacity duration-500 motion-reduce:transition-none", !on && "opacity-0")} />
        <span className="line-clamp-2 text-balance pb-2 pt-1.5 font-bk-body text-[14px] font-medium leading-[1.5] text-bk-ink group-hover:underline lg:text-[15px]">{part.title}</span>
      </StoreLink>
      <button
        type="button"
        aria-pressed={on}
        aria-label={t2String("add_named", locale, { name: part.title })}
        onClick={() => {
          buzz(on ? 5 : 12);
          (on ? less : add)();
        }}
        className={cn("flex h-12 w-full items-center justify-between px-2.5 transition-[transform,background-color] duration-bk-fast active:scale-[.97] motion-reduce:transition-none", on ? "bg-bk-primary text-bk-on-primary" : "bg-bk-ink/10 text-bk-ink")}
      >
        <bdi className="whitespace-nowrap font-bk-display font-semibold leading-none" style={{ fontSize: PRICE_SIZE }}>
          {formatPriceParts(part.price, locale).amount}
        </bdi>
        <T2Icon name={on ? "check" : "plus"} className="h-[18px] w-[18px] shrink-0" />
      </button>
    </li>
  );
}

export function DeskRowClient({ parts, heading, locale }: { parts: DeskPart[]; heading: string; locale: LocaleCode }) {
  const hydrated = useCartHydrated();
  const items = useCart((s) => s.items);
  // Chosen once the saved cart is read: a tap never moves the parts about.
  const shown = useMemo(() => (hydrated ? stillMissing(parts) : parts).slice(0, SHOWN), [hydrated, parts]);
  const pieces = hydrated ? items.reduce((sum, i) => sum + i.quantity, 0) : 0;
  const total = formatPriceParts(items.reduce((sum, i) => sum + i.price * i.quantity, 0), locale);
  const longest = Math.max(...shown.map((part) => nameWidth(formatPriceParts(part.price, locale).amount)));

  return (
    <section className={cn("px-4 pb-4 pt-6", flow(locale))}>
      <div className="mx-auto max-w-xl">
        <div className="mb-3 flex min-h-[48px] flex-wrap items-end justify-between gap-x-4">
          {heading && (
            <h2 data-i18n-field="heading_i18n" className="font-bk-display text-[22px] font-bold leading-snug text-bk-ink">
              {heading}
            </h2>
          )}
          <p aria-live="polite" className="ms-auto text-end">
            {pieces > 0 && (
              <StoreLink href="/cart" className="block motion-safe:animate-[nd-up_.4s_cubic-bezier(.2,.8,.2,1)]">
                <span className="block font-bk-body text-[13px] leading-normal text-bk-ink-soft">{(IN_CART[locale] ?? IN_CART.ar).replace("{pieces}", formatPieces(pieces, locale))}</span>
                <span className="block whitespace-nowrap font-bk-display text-[19px] font-bold leading-snug text-bk-primary-text">
                  <bdi>{total.amount}</bdi> <span className="font-bk-body text-[12px] font-normal text-bk-ink-soft">{total.currency}</span>
                </span>
              </StoreLink>
            )}
          </p>
        </div>
        <ul className={cn("grid gap-2.5", shown.length > 2 ? "grid-cols-3" : "grid-cols-2")} style={{ "--ems": longest * 1.2 } as CSSProperties}>
          {shown.map((part) => (
            <Part key={part.id} part={part} locale={locale} />
          ))}
        </ul>
      </div>
    </section>
  );
}
