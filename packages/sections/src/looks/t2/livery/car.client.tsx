"use client";

// The number plate the shopper writes their car on, and what it leads to:
// a WhatsApp message to the shop that already names the car, or the shop's
// own search. On a product page the message names the product too.

import { useId, useRef, type RefObject } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { T2Icon } from "../icons";
import { flow } from "../kit";
import { latinDigits, useCar } from "./use-car";

const TEXT = {
  car: { ar: "سيارتك", en: "Your car", ku: "ئۆتۆمبێلەکەت" },
  car_hint: { ar: "كيا سبورتج", en: "Kia Sportage", ku: "کیا سپۆرتاج" },
  year: { ar: "الموديل", en: "Year", ku: "مۆدێل" },
  search: { ar: "دوّر بالمتجر", en: "Search the shop", ku: "لە فرۆشگا بگەڕێ" },
  ask_shop: { ar: "هلو، سيارتي {car}. شنو عندكم يركب عليها؟", en: "Hello, my car is a {car}. What do you have that fits it?", ku: "سڵاو، ئۆتۆمبێلەکەم {car}ە. چیتان هەیە بۆی بگونجێت؟" },
  ask_product: { ar: "هلو، «{product}» يركب على {car}؟", en: "Hello, does “{product}” fit a {car}?", ku: "سڵاو، «{product}» لەگەڵ {car} دەگونجێت؟" },
} as const;
const say = (k: keyof typeof TEXT, l: LocaleCode) => TEXT[k][l] ?? TEXT[k].ar;

function PlateFields({ cars, locale, nameRef }: { cars: string[]; locale: LocaleCode; nameRef: RefObject<HTMLInputElement | null> }) {
  const [car, save] = useCar();
  const list = useId();
  return (
    <div className="lv-plate flex items-stretch overflow-hidden !rounded-2xl">
      <span aria-hidden="true" className="w-3.5 bg-bk-primary" />
      <label className="min-w-0 flex-1 px-4 py-2.5">
        <span className="block font-bk-body text-[12.5px] font-medium text-bk-ink-soft">{say("car", locale)}</span>
        <input
          ref={nameRef}
          type="text"
          value={car.name}
          maxLength={40}
          list={cars.length > 0 ? list : undefined}
          autoComplete="off"
          enterKeyHint="next"
          placeholder={say("car_hint", locale)}
          onChange={(e) => save({ ...car, name: e.target.value })}
          className="w-full bg-transparent font-bk-display text-[26px] font-black leading-[1.35] text-bk-ink outline-none placeholder:text-bk-ink/30 lg:text-[36px]"
        />
        {cars.length > 0 && (
          <datalist id={list}>
            {cars.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        )}
      </label>
      <label className="w-[104px] shrink-0 border-s-[2.5px] border-bk-ink px-3 py-2.5 lg:w-[140px]">
        <span className="block font-bk-body text-[12.5px] font-medium text-bk-ink-soft">{say("year", locale)}</span>
        <input
          type="text"
          inputMode="numeric"
          value={car.year}
          maxLength={4}
          autoComplete="off"
          placeholder="2021"
          onChange={(e) => save({ ...car, year: latinDigits(e.target.value).replace(/\D/g, "") })}
          className="w-full bg-transparent font-bk-display text-[26px] font-black leading-[1.35] tabular-nums text-bk-ink outline-none placeholder:text-bk-ink/30 lg:text-[36px]"
        />
      </label>
    </div>
  );
}

const ACT = "flex min-h-[60px] items-center justify-between gap-3 rounded-2xl px-6 font-bk-display text-[19px] font-extrabold transition-transform duration-bk-fast active:scale-[0.98] motion-reduce:transition-none";

export function CarPlate({
  cars,
  locale,
  whatsapp,
  product,
  cta,
  search,
}: {
  cars: string[];
  locale: LocaleCode;
  /** The shop's chat link, or null when it has none. */
  whatsapp: string | null;
  /** Asking about one product instead of the whole shop. */
  product?: string;
  cta: string;
  search: boolean;
}) {
  const [car] = useCar();
  const nameRef = useRef<HTMLInputElement | null>(null);
  const name = car.name.trim();
  const written = `${name} ${car.year}`.trim();
  const ask = say(product ? "ask_product" : "ask_shop", locale)
    .replace("{car}", written)
    .replace("{product}", product ?? "");
  const arrow = <T2Icon name={locale === "en" ? "forward" : "back"} />;
  return (
    <div className={cn("space-y-2.5", flow(locale))}>
      <PlateFields cars={cars} locale={locale} nameRef={nameRef} />
      <div className={cn("grid gap-2.5", whatsapp && search && "sm:grid-cols-2")}>
        {whatsapp &&
          (name ? (
            <a href={`${whatsapp}?text=${encodeURIComponent(ask)}`} target="_blank" rel="noopener noreferrer" className={cn(ACT, "bg-bk-primary text-bk-on-primary")}>
              {cta}
              {arrow}
            </a>
          ) : (
            // No car yet: the button takes the shopper to the plate.
            <button type="button" onClick={() => nameRef.current?.focus()} className={cn(ACT, "bg-bk-primary text-bk-on-primary")}>
              {cta}
              {arrow}
            </button>
          ))}
        {search && (
          <StoreLink href={name ? `/search?q=${encodeURIComponent(name)}` : "/search"} className={cn(ACT, whatsapp ? "bg-bk-surface text-bk-ink" : "bg-bk-primary text-bk-on-primary")}>
            {say("search", locale)}
            <T2Icon name="search" />
          </StoreLink>
        )}
      </div>
    </div>
  );
}
