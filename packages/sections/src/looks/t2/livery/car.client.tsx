"use client";

// The number plate the shopper writes their car on, and what the shop
// answers from the cars written on its products: at the top of the shop the
// products that fit it, on a product page whether this one does. What the
// lists do not say is a WhatsApp question to the shop, never a "no".

import { useMemo, useRef, type ReactNode, type RefObject } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { askCarFits, carLabel, carYears, readCarFits, suggestCars, writeCarFits, type CarFits } from "@scheniders/shared/car-fit";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { T2Icon } from "../icons";
import { flow, latinDigits } from "../kit";
import { Pic } from "../pic";
import { FitSign, PricePlate } from "./plate";
import { useCar, type Car } from "./use-car";

const TEXT = {
  car: { ar: "سيارتك", en: "Your car", ku: "ئۆتۆمبێلەکەت" },
  car_hint: { ar: "كيا سبورتج", en: "Kia Sportage", ku: "کیا سپۆرتاج" },
  year: { ar: "الموديل", en: "Year", ku: "مۆدێل" },
  search: { ar: "دوّر بالمتجر", en: "Search the shop", ku: "لە فرۆشگا بگەڕێ" },
  ask_shop: { ar: "هلو، سيارتي {car}. شنو عندكم يركب عليها؟", en: "Hello, my car is a {car}. What do you have that fits it?", ku: "سڵاو، ئۆتۆمبێلەکەم {car}ە. چیتان هەیە بۆی بگونجێت؟" },
  ask_product: { ar: "هلو، «{product}» يركب على {car}؟", en: "Hello, does “{product}” fit a {car}?", ku: "سڵاو، «{product}» لەگەڵ {car} دەگونجێت؟" },
  fits: { ar: "يركب على {car}", en: "Fits {car}", ku: "لەگەڵ {car} دەگونجێت" },
  needs_year: { ar: "يركب على {car} {years}. اكتب الموديل ونتأكد.", en: "Fits {car} {years}. Add your year to be sure.", ku: "لەگەڵ {car} {years} دەگونجێت. مۆدێلەکەت بنووسە." },
  other_years: { ar: "مكتوب لموديلات {years}.", en: "Listed for {years} models.", ku: "بۆ مۆدێلی {years} نووسراوە." },
  needs_model: { ar: "اكتب نوع السيارة هم، مثل {car}.", en: "Add the model too, like {car}.", ku: "جۆری ئۆتۆمبێلەکەش بنووسە، وەک {car}." },
  not_listed: { ar: "{car} مو بالقائمة.", en: "{car} isn't on the list.", ku: "{car} لە لیستەکەدا نییە." },
  ask_us: { ar: "اسألنا ونتأكد وياك.", en: "Ask us and we'll check.", ku: "لێمان بپرسە، بۆت دڵنیا دەبینەوە." },
  more: { ar: "ما لكيت اللي تريده؟", en: "Didn't find it?", ku: "ئەوەی دەتەوێت نەتدۆزیەوە؟" },
  whatsapp: { ar: "اسألنا على واتساب", en: "Ask us on WhatsApp", ku: "لە واتسئاپ لێمان بپرسە" },
} as const;

function say(k: keyof typeof TEXT, l: LocaleCode, vars: Record<string, string> = {}): string {
  let s: string = TEXT[k][l] ?? TEXT[k].ar;
  for (const [name, value] of Object.entries(vars)) s = s.replace(`{${name}}`, value);
  return s;
}

/** The car as the shop's lists spell it, with its year. */
const written = (car: Car, locale: LocaleCode): string => (car.name.trim() ? `${carLabel(car.name, locale)} ${car.year}`.trim() : "");

const OFFERED = 6;

function Plate({
  own,
  first = false,
  locale,
  nameRef,
}: {
  /** The shop's cars, offered before the common ones. */
  own: string[];
  /** Offers a few before anything is typed, on one line at most. */
  first?: boolean;
  locale: LocaleCode;
  nameRef?: RefObject<HTMLInputElement | null>;
}) {
  const [car, save] = useCar();
  const name = car.name.trim();
  const offered = name || first ? suggestCars(name, locale, OFFERED, own) : [];
  return (
    <div className="space-y-2.5">
      <div className="lv-plate flex items-stretch overflow-hidden !rounded-2xl">
        <span aria-hidden="true" className="w-3.5 bg-bk-primary" />
        <label className="min-w-0 flex-1 px-4 py-2.5">
          <span className="block font-bk-body text-[12.5px] font-medium text-bk-ink-soft">{say("car", locale)}</span>
          <input
            ref={nameRef}
            type="text"
            value={car.name}
            maxLength={40}
            autoComplete="off"
            enterKeyHint="next"
            placeholder={say("car_hint", locale)}
            onChange={(e) => save({ ...car, name: e.target.value })}
            className="w-full bg-transparent font-bk-display text-[26px] font-black leading-[1.35] text-bk-ink outline-none placeholder:text-bk-ink/30 lg:text-[36px]"
          />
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
      {offered.length > 0 && !offered.includes(name) && (
        <ul className={cn("-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0", first && "max-lg:[@media(max-height:600px)]:hidden lg:h-11 lg:overflow-hidden")}>
          {offered.map((c) => (
            <li key={c} className="shrink-0">
              <button
                type="button"
                onClick={() => save({ ...car, name: c })}
                className="min-h-11 rounded-xl bg-bk-surface-alt px-4 font-bk-body text-[15px] font-bold text-bk-ink transition-transform duration-bk-fast active:scale-95 motion-reduce:transition-none"
              >
                <bdi>{c}</bdi>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const ACT = "flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl px-6 font-bk-display text-[19px] font-extrabold transition-transform duration-bk-fast active:scale-[0.98] motion-reduce:transition-none";
const FIRST = "bg-bk-primary text-bk-on-primary";
const SECOND = "bg-bk-surface-alt text-bk-ink";

const chat = (whatsapp: string, text: string) => ({ href: `${whatsapp}?text=${encodeURIComponent(text)}`, target: "_blank", rel: "noopener noreferrer" });

function Arrow({ locale }: { locale: LocaleCode }) {
  return <T2Icon name={locale === "en" ? "forward" : "back"} />;
}

/* ── The top of the shop ───────────────────────────────────────────── */

/** A product with its cars written on it: what its card needs, and no more. */
export interface FitProduct {
  id: string;
  name: string;
  href: string;
  image_url: string;
  price: number;
  cars: string;
}

interface Found {
  product: FitProduct;
  /** The cars or years it is written for, when the shopper's own words leave it open. */
  note: string;
  /** 0 = this car, 1 = this car for some years or models, 2 = every car. */
  rank: 0 | 1 | 2;
}

function findFits(products: (FitProduct & { fits: CarFits })[], car: Car, locale: LocaleCode): Found[] {
  return products
    .flatMap((product): Found[] => {
      if (product.fits === "all") return [{ product, note: writeCarFits("all", locale), rank: 2 }];
      const answer = askCarFits(product.fits, car);
      switch (answer.is) {
        case "fits":
          return [{ product, note: "", rank: 0 }];
        case "needs_year":
          return [{ product, note: carYears(answer.fit, locale), rank: 1 }];
        case "needs_model":
          return [{ product, note: writeCarFits(answer.fits, locale), rank: 1 }];
        default:
          return [];
      }
    })
    .sort((a, b) => a.rank - b.rank);
}

/** Every car named on the products, the ones on most of them first. */
function namedCars(products: { fits: CarFits }[], locale: LocaleCode): string[] {
  const count = new Map<string, number>();
  for (const { fits } of products) {
    if (fits === "all") continue;
    for (const name of new Set(fits.map((f) => carLabel(f.car, locale)))) count.set(name, (count.get(name) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

export function CarHome({
  products,
  cars,
  locale,
  whatsapp,
  cta,
  search,
}: {
  products: FitProduct[];
  /** The merchant's own cars to offer. */
  cars: string[];
  locale: LocaleCode;
  /** The shop's chat link, or null when it has none. */
  whatsapp: string | null;
  cta: string;
  search: boolean;
}) {
  const [car] = useCar();
  const nameRef = useRef<HTMLInputElement | null>(null);
  const foundRef = useRef<HTMLDivElement | null>(null);
  const read = useMemo(() => products.flatMap((p) => { const fits = readCarFits(p.cars); return fits ? [{ ...p, fits }] : []; }), [products]);
  const own = useMemo(() => [...cars, ...namedCars(read, locale)], [cars, read, locale]);
  const typed = car.name.trim();
  // Two letters are not a car yet: only products that name it answer them.
  const found = useMemo(() => (typed ? findFits(read, car, locale).filter((f) => f.rank < 2 || typed.length > 2) : []), [read, typed, car, locale]);
  const mine = written(car, locale);
  const ask = say("ask_shop", locale, { car: mine });
  const lookUp = typed ? `/search?q=${encodeURIComponent(carLabel(typed, locale))}` : "/search";
  const label = (
    <>
      {cta}
      <Arrow locale={locale} />
    </>
  );
  return (
    <div className={flow(locale)}>
      <div className="space-y-2.5 lg:me-auto lg:max-w-3xl">
        <Plate own={own} first locale={locale} nameRef={nameRef} />
        <div className={cn("grid gap-2.5", search && "sm:grid-cols-2")}>
          {!typed || found.length > 0 ? (
            // No car yet: the button takes the shopper to the plate. With one: to what fits it.
            <button
              type="button"
              onClick={() => (typed ? foundRef.current?.scrollIntoView({ block: "center" }) : nameRef.current?.focus())}
              className={cn(ACT, FIRST)}
            >
              {label}
            </button>
          ) : whatsapp ? (
            <a {...chat(whatsapp, ask)} className={cn(ACT, FIRST)}>
              {label}
            </a>
          ) : (
            <StoreLink href={lookUp} className={cn(ACT, FIRST)}>
              {label}
            </StoreLink>
          )}
          {search && (
            <StoreLink href={lookUp} className={cn(ACT, SECOND)}>
              {say("search", locale)}
              <T2Icon name="search" />
            </StoreLink>
          )}
        </div>
      </div>
      <div ref={foundRef} data-car-found={found.length > 0 || undefined} className="scroll-mt-24">
        <div role="status">
          {found.length > 0 && (
            <h2 className="mb-4 mt-8 font-bk-display text-[clamp(28px,8vw,52px)] font-black leading-[1.15] text-bk-ink">
              {say("fits", locale, { car: found[0].rank === 2 ? writeCarFits("all", locale) : mine })}
            </h2>
          )}
        </div>
        {found.length > 0 && (
          <ul className="-mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-3 [scrollbar-width:none] lg:mx-0 lg:gap-4 lg:px-0">
            {found.slice(0, 12).map(({ product, note, rank }, i) => (
              <li
                key={product.id}
                style={{ animationDelay: `${Math.min(i, 5) * 60}ms` }}
                className="lv-in relative flex w-[46vw] max-w-[220px] shrink-0 snap-start flex-col overflow-hidden rounded-[22px] bg-bk-surface-alt [--from:-40%] lg:w-[240px] lg:max-w-none"
              >
                <span className="relative block aspect-[6/5]">
                  <Pic src={product.image_url} alt="" sizes="(max-width:1024px) 46vw, 240px" className="p-4" />
                </span>
                <span className="flex flex-1 flex-col p-3.5">
                  <StoreLink href={product.href} className="line-clamp-2 font-bk-display text-[17px] font-bold leading-[1.35] text-bk-ink after:absolute after:inset-0 after:content-['']">
                    {product.name}
                  </StoreLink>
                  {note && (rank === 1 || found[0].rank < 2) && <span className="mt-1 line-clamp-2 font-bk-body text-[13px] tabular-nums text-bk-ink-soft">{note}</span>}
                  <span className="mt-auto pt-3">
                    <PricePlate price={product.price} locale={locale} />
                  </span>
                </span>
              </li>
            ))}
            {whatsapp && (
              <li className="flex w-[46vw] max-w-[220px] shrink-0 snap-start lg:w-[240px] lg:max-w-none">
                <a {...chat(whatsapp, ask)} className={cn("flex w-full flex-col justify-between gap-6 rounded-[22px] p-4 font-bk-display", FIRST)}>
                  <span className="text-[22px] font-extrabold leading-[1.25]">{say("more", locale)}</span>
                  <span className="flex items-center justify-between gap-2 text-[16px] font-bold">
                    {say("whatsapp", locale)}
                    <Arrow locale={locale} />
                  </span>
                </a>
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ── A product page ────────────────────────────────────────────────── */

function Answer({ fits, car, locale, canAsk }: { fits: CarFits; car: Car; locale: LocaleCode; canAsk: boolean }) {
  const answer = askCarFits(fits, car);
  const mine = written(car, locale);
  if (answer.is === "fits") return <FitSign note={answer.fit && carYears(answer.fit, locale)}>{say("fits", locale, { car: mine })}</FitSign>;
  const line =
    answer.is === "needs_year"
      ? say("needs_year", locale, { car: carLabel(answer.fit.car, locale), years: carYears(answer.fit, locale) })
      : answer.is === "needs_model"
        ? say("needs_model", locale, { car: carLabel(answer.fits[0].car, locale) })
        : answer.is === "other_years"
          ? say("other_years", locale, { years: carYears(answer.fit, locale) })
          : say("not_listed", locale, { car: mine });
  const ask = canAsk && (answer.is === "other_years" || answer.is === "not_listed") ? ` ${say("ask_us", locale)}` : "";
  return <p className="rounded-2xl bg-bk-surface-alt px-5 py-4 font-bk-body text-[17px] font-medium leading-[1.7] text-bk-ink">{line + ask}</p>;
}

export function CarCheck({
  cars,
  product,
  locale,
  whatsapp,
  cta,
  children,
}: {
  /** The product's own line of cars, "" when the merchant wrote none. */
  cars: string;
  product: string;
  locale: LocaleCode;
  whatsapp: string | null;
  cta: string;
  /** The list, drawn on the server. */
  children?: ReactNode;
}) {
  const [car] = useCar();
  const nameRef = useRef<HTMLInputElement | null>(null);
  const fits = useMemo(() => readCarFits(cars), [cars]);
  const own = useMemo(() => (fits && fits !== "all" ? fits.map((f) => f.car) : []), [fits]);
  const typed = car.name.trim();
  const sure = Boolean(fits && typed && askCarFits(fits, car).is === "fits");
  const label = (
    <>
      {cta}
      <Arrow locale={locale} />
    </>
  );
  // Once the list has said yes, asking is the smaller thing to do.
  const act = cn(ACT, sure ? "bg-bk-surface-alt text-bk-ink" : FIRST);
  return (
    <div className={cn("space-y-2.5", flow(locale))}>
      <Plate own={own} locale={locale} nameRef={nameRef} />
      <div role="status">{fits && typed && <Answer fits={fits} car={car} locale={locale} canAsk={whatsapp !== null} />}</div>
      {children}
      {whatsapp &&
        (typed ? (
          <a {...chat(whatsapp, say("ask_product", locale, { product, car: written(car, locale) }))} className={act}>
            {label}
          </a>
        ) : (
          <button type="button" onClick={() => nameRef.current?.focus()} className={act}>
            {label}
          </button>
        ))}
    </div>
  );
}
