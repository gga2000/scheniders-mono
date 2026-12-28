"use client";

// The number plate the shopper writes their car on, and what the shop
// answers from the cars written on its products: at the top of the shop the
// products that fit it, on a product page whether this one does. What the
// lists do not say is a WhatsApp question to the shop, never a "no".

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type ReactNode, type RefObject } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { askCarFits, carLabel, carYears, readCarFits, suggestCars, writeCarFits, type CarFits } from "@scheniders/shared/car-fit";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { buzz, useStill } from "../../t5/press";
import { T2Icon } from "../icons";
import { flow, latinDigits } from "../kit";
import { Pic } from "../pic";
import { FitSign, PricePlate } from "./plate";
import { savedCar, sayCar, useCar, type Car } from "./use-car";

const TEXT = {
  car: { ar: "سيارتك", en: "Your car", ku: "ئۆتۆمبێلەکەت" },
  car_hint: { ar: "مثل كيا سبورتج", en: "Like Kia Sportage", ku: "وەک کیا سپۆرتاج" },
  year: { ar: "الموديل", en: "Year", ku: "مۆدێل" },
  year_hint: { ar: "مثل 2021", en: "Like 2021", ku: "وەک 2021" },
  change: { ar: "غيّرها", en: "Change", ku: "بیگۆڕە" },
  search: { ar: "دوّر بالمتجر", en: "Search the shop", ku: "لە فرۆشگا بگەڕێ" },
  ask_shop: { ar: "هلو، سيارتي {car}. شنو عندكم يركب عليها؟", en: "Hello, my car is a {car}. What do you have that fits it?", ku: "سڵاو، ئۆتۆمبێلەکەم {car}ە. چیتان هەیە بۆی بگونجێت؟" },
  ask_product: { ar: "هلو، «{product}» يركب على {car}؟", en: "Hello, does “{product}” fit a {car}?", ku: "سڵاو، «{product}» لەگەڵ {car} دەگونجێت؟" },
  fits: { ar: "يركب على {car}", en: "Fits {car}", ku: "لەگەڵ {car} دەگونجێت" },
  needs_year: { ar: "يركب على {car} {years}. اكتب الموديل ونتأكد.", en: "Fits {car} {years}. Add your year to be sure.", ku: "لەگەڵ {car} {years} دەگونجێت. مۆدێلەکەت بنووسە." },
  other_years: { ar: "مكتوب لموديلات {years}.", en: "Listed for {years} models.", ku: "بۆ مۆدێلی {years} نووسراوە." },
  needs_model: { ar: "اكتب نوع السيارة هم، مثل {car}.", en: "Add the model too, like {car}.", ku: "جۆری ئۆتۆمبێلەکەش بنووسە، وەک {car}." },
  not_listed: { ar: "{car} مو بالقائمة.", en: "{car} isn't on the list.", ku: "{car} لە لیستەکەدا نییە." },
  ask_us: { ar: "اسألنا ونتأكد وياك.", en: "Ask us and we'll check.", ku: "لێمان بپرسە، بۆت دڵنیا دەبینەوە." },
  no_list: { ar: "اكتب سيارتك ونتأكد وياك على واتساب.", en: "Write your car and we'll check with you on WhatsApp.", ku: "ئۆتۆمبێلەکەت بنووسە، لە واتسئاپ بۆت دڵنیا دەبینەوە." },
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
/** Like the two blinks of the car's lights. */
const UNLOCKED = [18, 60, 18];

// A field cuts at its line: this one has room for the tail of «سبورتج». Its hint
// cuts at a shorter line that no class can change, so it is not cut downwards.
const FIELD =
  "-mt-1 w-full bg-transparent font-bk-display text-[26px] font-black leading-[1.7] text-bk-ink outline-none placeholder:text-bk-ink placeholder:opacity-55 placeholder:[overflow:clip_visible] lg:text-[34px]";
const FIELD_NAME = "block font-bk-body text-[13px] font-medium leading-[1.4] text-bk-ink-soft lg:text-[14px]";

/** What stays free over the plate and under its list when the page moves for them. */
const AROUND = 12;

/** A phone's keyboard covers half the window: the page moves up until the cars
 *  under the plate stand over it, but never the plate itself out of sight. */
function useListInSight(open: boolean, plate: RefObject<HTMLElement | null>, list: RefObject<HTMLElement | null>, still: boolean) {
  useEffect(() => {
    const seen = window.visualViewport;
    if (!open || !seen) return;
    const move = () => {
      const from = plate.current?.getBoundingClientRect().top;
      const to = list.current?.getBoundingClientRect().bottom;
      if (from === undefined || to === undefined) return;
      const by = Math.min(to + AROUND - (seen.offsetTop + seen.height), from - AROUND - seen.offsetTop);
      if (by > 1) window.scrollBy({ top: by, behavior: still ? "auto" : "smooth" });
    };
    move();
    seen.addEventListener("resize", move);
    return () => seen.removeEventListener("resize", move);
  }, [open, plate, list, still]);
}

function Plate({
  own,
  locale,
  nameRef,
}: {
  /** The shop's cars, offered before the common ones. */
  own: string[];
  locale: LocaleCode;
  nameRef: RefObject<HTMLInputElement | null>;
}) {
  const [car, save] = useCar();
  // "" = the list is open on the best known cars; null = it is closed.
  const [typed, setTyped] = useState<string | null>(null);
  const plate = useRef<HTMLDivElement | null>(null);
  const list = useRef<HTMLUListElement | null>(null);
  /** The car as it was last said: a name that is left unchanged is not said again. */
  const said = useRef("");
  const name = car.name.trim();
  const offered = typed === null ? [] : suggestCars(typed, locale, OFFERED + 1, own).filter((c) => c !== name).slice(0, OFFERED);
  useListInSight(offered.length > 0, plate, list, useStill());

  const tell = (next: Car) => {
    said.current = next.name.trim();
    sayCar(next);
  };
  const write = (value: string) => {
    const next = { ...car, name: value };
    save(next);
    setTyped(value.trim());
    if (!value.trim()) tell(next);
  };
  const pick = (value: string) => {
    const next = { ...car, name: value };
    save(next);
    tell(next);
    buzz(UNLOCKED);
    setTyped(null);
    nameRef.current?.blur();
  };
  const leave = (e: FocusEvent) => {
    if (e.relatedTarget instanceof Node && list.current?.contains(e.relatedTarget)) return;
    // The list is already closed when a car was picked from it.
    if (typed !== null && name !== said.current) tell(car);
    setTyped(null);
  };

  return (
    <div ref={plate} className="relative">
      <div className={cn("lv-plate lv-mine flex h-[84px] items-stretch overflow-hidden lg:h-[100px]", readsRtl(locale) && "[--band:right]")}>
        <span aria-hidden="true" className="w-4 bg-bk-primary lg:w-5" />
        <label className="flex min-w-0 flex-1 cursor-text flex-col justify-center px-4">
          <span className={FIELD_NAME}>{say("car", locale)}</span>
          <input
            ref={nameRef}
            type="text"
            value={car.name}
            maxLength={40}
            autoComplete="off"
            enterKeyHint="done"
            placeholder={say("car_hint", locale)}
            onFocus={(e) => {
              said.current = name;
              setTyped("");
              e.target.select();
            }}
            onBlur={leave}
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className={cn(FIELD, "placeholder:text-[clamp(15px,4.8vw,20px)] placeholder:font-medium lg:placeholder:text-[25px]")}
          />
        </label>
        <label className="flex w-[104px] shrink-0 cursor-text flex-col justify-center border-s-[2.5px] border-bk-ink px-3 lg:w-[144px] lg:px-4">
          <span className={FIELD_NAME}>{say("year", locale)}</span>
          <input
            type="text"
            inputMode="numeric"
            value={car.year}
            maxLength={4}
            autoComplete="off"
            enterKeyHint="done"
            placeholder={say("year_hint", locale)}
            onChange={(e) => save({ ...car, year: latinDigits(e.target.value).replace(/\D/g, "") })}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className={cn(FIELD, "tabular-nums placeholder:text-[clamp(14px,4.1vw,16.5px)] placeholder:font-medium lg:placeholder:text-[23px]")}
          />
        </label>
      </div>
      {offered.length > 0 && (
        <ul ref={list} onBlur={leave} className="absolute inset-x-0 top-full z-10 mt-2 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-1.5 rounded-[20px] bg-bk-surface-alt p-2 shadow-[0_28px_56px_-18px_rgb(0_0_0/.55),0_0_0_1px_rgb(0_0_0/.06)]">
          {offered.map((c) => (
            <li key={c}>
              <button
                type="button"
                // The field keeps the keyboard until the tap has landed.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(c)}
                className="flex min-h-12 w-full items-center rounded-xl bg-bk-surface/50 px-4 text-start font-bk-body text-[16px] font-bold leading-snug text-bk-ink transition-colors duration-bk-fast hover:bg-bk-surface active:bg-bk-surface"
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

const ACT = "flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-[min(24px,5.5vw)] font-bk-display text-[length:clamp(16px,5.1vw,20px)] font-extrabold transition-transform duration-bk-fast active:scale-[0.98] motion-reduce:transition-none lg:min-h-16 lg:text-[22px]";
const FIRST = "bg-bk-primary text-bk-on-primary";
const SECOND = "bg-bk-surface-alt text-bk-ink";

const chat = (whatsapp: string, text: string) => ({ href: `${whatsapp}?text=${encodeURIComponent(text)}`, target: "_blank", rel: "noopener noreferrer" });

function Arrow({ locale }: { locale: LocaleCode }) {
  return <T2Icon name={locale === "en" ? "forward" : "back"} className="ms-auto h-5 w-5 shrink-0" />;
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
  const still = useStill();
  const nameRef = useRef<HTMLInputElement | null>(null);
  const foundRef = useRef<HTMLDivElement | null>(null);
  const rowRef = useRef<HTMLUListElement | null>(null);
  const read = useMemo(() => products.flatMap((p) => { const fits = readCarFits(p.cars); return fits ? [{ ...p, fits }] : []; }), [products]);
  const own = useMemo(() => [...cars, ...namedCars(read, locale)], [cars, read, locale]);
  const typed = car.name.trim();
  // Two letters are not a car yet: only products that name it answer them.
  const found = useMemo(() => (typed ? findFits(read, car, locale).filter((f) => f.rank < 2 || typed.length > 2) : []), [read, typed, car, locale]);
  const mine = written(car, locale);
  const ask = say("ask_shop", locale, { car: mine });
  // Another car is another answer, read from its start. The browser would keep the
  // card that stood first in view, and hide the parts made for this car before it.
  useLayoutEffect(() => {
    if (rowRef.current) rowRef.current.scrollLeft = 0;
  }, [mine]);
  const lookUp = typed ? `/search?q=${encodeURIComponent(carLabel(typed, locale))}` : "/search";
  const label = (
    <>
      <span data-i18n-field="cta_label_i18n">{cta}</span>
      {found.length > 0 && (
        <bdi key={mine} className="lv-count grid h-8 min-w-8 place-items-center rounded-[10px] px-2 text-[18px] font-black leading-none tabular-nums lg:h-9 lg:min-w-9">{found.length}</bdi>
      )}
      <Arrow locale={locale} />
    </>
  );
  return (
    <div className={flow(locale)}>
      <div className="lv-ask relative z-[2] mx-auto -mt-16 max-w-[96rem] px-4 lg:-mt-24 lg:px-10">
        <div className="lg:me-auto lg:max-w-3xl">
          <Plate own={own} locale={locale} nameRef={nameRef} />
          <div className="mt-2.5 flex gap-2.5 lg:mt-3">
            {!typed || found.length > 0 ? (
              // No car yet: the button takes the shopper to the plate. With one: to what fits it.
              <button
                type="button"
                onClick={() => (typed ? foundRef.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" }) : nameRef.current?.focus())}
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
              <StoreLink href={lookUp} aria-label={say("search", locale)} className={cn("lv-look-up grid w-[60px] shrink-0 place-items-center rounded-2xl lg:w-16", SECOND)}>
                <T2Icon name="search" className="h-6 w-6" />
              </StoreLink>
            )}
          </div>
        </div>
      </div>
      <div ref={foundRef} data-car-found={found.length > 0 || undefined} className="mx-auto max-w-[96rem] scroll-mt-20 px-4 lg:scroll-mt-[104px] lg:px-10">
        <div role="status">
          {found.length > 0 && (
            <h2 className="mb-4 mt-8 font-bk-display text-[clamp(28px,8vw,52px)] font-black leading-[max(1.15,var(--t2-lead,0))] text-bk-ink">
              {say("fits", locale, { car: found[0].rank === 2 ? writeCarFits("all", locale) : mine })}
            </h2>
          )}
        </div>
        {found.length > 0 && (
          <ul ref={rowRef} className="-mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-3 [scrollbar-width:none] lg:mx-0 lg:scroll-px-0 lg:gap-4 lg:px-0">
            {/* Two of them and the edge of a third on a phone, so the row is seen to go on. */}
            {found.slice(0, 12).map(({ product, note, rank }, i) => (
              <li
                key={product.id}
                style={{ animationDelay: `${Math.min(i, 5) * 60}ms` }}
                className="lv-in relative flex w-[42vw] max-w-[220px] shrink-0 snap-start flex-col overflow-hidden rounded-[22px] bg-bk-surface-alt [--from:-40%] [container-type:inline-size] lg:w-[240px] lg:max-w-none"
              >
                <span className="relative block aspect-[6/5]">
                  <Pic src={product.image_url} alt="" sizes="(max-width:1024px) 42vw, 240px" className="p-4" />
                </span>
                <span className="flex flex-1 flex-col p-3 [&_.lv-plate]:[--beside:24px]">
                  <StoreLink href={product.href} className="line-clamp-2 text-balance font-bk-display text-[17px] font-bold leading-[max(1.35,var(--t2-lines,0))] text-bk-ink after:absolute after:inset-0 after:content-['']">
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
              <li className="flex w-[42vw] max-w-[220px] shrink-0 snap-start lg:w-[240px] lg:max-w-none">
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

/** What the list says to a car it does not simply name. */
function lineFor(fits: CarFits, car: Car, locale: LocaleCode, canAsk: boolean): string {
  const answer = askCarFits(fits, car);
  switch (answer.is) {
    case "fits":
      return "";
    case "needs_year":
      return say("needs_year", locale, { car: carLabel(answer.fit.car, locale), years: carYears(answer.fit, locale) });
    case "needs_model":
      return say("needs_model", locale, { car: carLabel(answer.fits[0].car, locale) });
    default: {
      const line = answer.is === "other_years" ? say("other_years", locale, { years: carYears(answer.fit, locale) }) : say("not_listed", locale, { car: written(car, locale) });
      return canAsk ? `${line} ${say("ask_us", locale)}` : line;
    }
  }
}

function Sign({ fits, car, locale, action }: { fits: CarFits; car: Car; locale: LocaleCode; action?: ReactNode }) {
  const answer = askCarFits(fits, car);
  return (
    <FitSign className="min-h-[84px] lg:min-h-[100px]" note={answer.is === "fits" && answer.fit ? carYears(answer.fit, locale) : undefined} action={action}>
      {say("fits", locale, { car: written(car, locale) })}
    </FitSign>
  );
}

const fitsNow = (fits: CarFits | null, car: Car): boolean => fits !== null && car.name.trim() !== "" && askCarFits(fits, car).is === "fits";

/** Right over the page's own button. The plate, and under it what the list says
 *  to the car on it. A shopper whose car is known already reads the answer in
 *  the plate's place. The way to the shop's chat is there only once the list has
 *  nothing to say to their car, and never as loud as the button under it. */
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
  // Told by the car the page opened with, not by the one being typed: the plate
  // never goes away under the shopper's fingers.
  const [known, setKnown] = useState(false);
  useEffect(() => setKnown(fitsNow(fits, savedCar())), [fits]);
  const change = useRef(false);
  useEffect(() => {
    if (known || !change.current) return;
    change.current = false;
    nameRef.current?.focus();
  }, [known]);
  const typed = car.name.trim() !== "";
  const answered = fitsNow(fits, car);

  if (fits && known && answered) {
    return (
      <div className={cn("space-y-2.5", flow(locale))}>
        <Sign
          fits={fits}
          car={car}
          locale={locale}
          action={
            <button
              type="button"
              onClick={() => {
                change.current = true;
                setKnown(false);
              }}
              className="-my-2 ms-auto min-h-12 shrink-0 font-bk-body text-[15px] font-bold underline underline-offset-4"
            >
              {say("change", locale)}
            </button>
          }
        />
        {children}
      </div>
    );
  }
  const line = fits && typed ? lineFor(fits, car, locale, whatsapp !== null) : "";
  const unanswered = typed && (!fits || ["not_listed", "other_years"].includes(askCarFits(fits, car).is));
  return (
    <div className={cn("space-y-2.5", flow(locale))}>
      <Plate own={own} locale={locale} nameRef={nameRef} />
      <div role="status">
        {fits && answered && <Sign fits={fits} car={car} locale={locale} />}
        {line && <p className="rounded-2xl bg-bk-surface-alt px-5 py-4 font-bk-body text-[17px] font-medium leading-[1.7] text-bk-ink">{line}</p>}
      </div>
      {whatsapp && unanswered && (
        <a {...chat(whatsapp, say("ask_product", locale, { product, car: written(car, locale) }))} className={cn(ACT, SECOND)}>
          <span data-i18n-field="cta_label_i18n">{cta}</span>
          <Arrow locale={locale} />
        </a>
      )}
      {!fits && !typed && <p className="font-bk-body text-[15px] leading-relaxed text-bk-ink">{say("no_list", locale)}</p>}
      {children}
    </div>
  );
}
