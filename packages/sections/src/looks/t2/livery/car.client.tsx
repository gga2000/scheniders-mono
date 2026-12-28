"use client";

// The number plate the shopper writes their car on, and what the shop
// answers from the cars written on its products: at the top of the shop the
// products that fit it, on a product page whether this one does, and there
// the plate itself says so. What the lists do not say is a question mark and
// the way to the shop's chat, never a "no".

import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type ReactNode, type RefObject } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { askCarFits, carLabel, carYears, readCarFits, suggestCars, writeCarFits, type CarFits } from "@scheniders/shared/car-fit";
import { lineWidths } from "../../../helpers/name-width";
import { WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { buzz, useStill } from "../../t5/press";
import { T2Icon } from "../icons";
import { flow, latinDigits, TITLE_BOX, WORDS_EDGE } from "../kit";
import { isCutOut, Pic } from "../pic";
import { answerWall, useCarAnswer } from "./answer";
import { PricePlate, Said, Tick, Unsure } from "./plate";
import { sayCar, useCar, type Car } from "./use-car";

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
  fits_on: { ar: "يركب على", en: "Fits", ku: "دەگونجێت لەگەڵ" },
  so_many: { ar: "تركب عليها", en: "fit it", ku: "دەگونجێن" },
  needs_year: { ar: "يركب على {car} {years}. اكتب الموديل ونتأكد.", en: "Fits {car} {years}. Add your year to be sure.", ku: "لەگەڵ {car} {years} دەگونجێت. مۆدێلەکەت بنووسە." },
  other_years: { ar: "مكتوب لموديلات {years}", en: "Listed for models {years}", ku: "بۆ مۆدێلی {years} نووسراوە" },
  needs_model: { ar: "اكتب نوع السيارة هم، مثل {car}.", en: "Add the model too, like {car}.", ku: "جۆری ئۆتۆمبێلەکەش بنووسە، وەک {car}." },
  not_listed: { ar: "مو بالقائمة", en: "Not on the list", ku: "لە لیستەکەدا نییە" },
  we_check: { ar: "نتأكد وياك", en: "We'll check with you", ku: "بۆت دڵنیا دەبینەوە" },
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
/** So many of the parts that fit show in the button that leads to them. */
const PEEK = 3;
/** Like the two blinks of the car's lights. */
const UNLOCKED = [18, 60, 18];

// A field cuts at its line: this one has room for the tail of «سبورتج». Its hint
// cuts at a shorter line that no class can change, so it is not cut downwards.
const FIELD =
  "-mt-1 h-11 w-full bg-transparent font-bk-display text-[26px] font-black leading-[1.7] text-bk-ink outline-none placeholder:text-bk-ink placeholder:opacity-55 placeholder:[overflow:clip_visible] lg:h-[58px] lg:text-[34px]";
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

/** What a product's list says to the car on the plate. */
interface Answer {
  /** A tick stands on the plate, or a question mark: the list does not say. */
  is: "yes" | "unsure";
  /** The line over the car's name. */
  over: string;
  car: string;
  /** The years it is written for, while the shopper has not given theirs. */
  years: string;
  /** The shopper's year would tell more: its field stays open. */
  waits: boolean;
}

function Plate({
  own,
  locale,
  nameRef,
  answerTo,
  joined = false,
}: {
  /** The shop's cars, offered before the common ones. */
  own: string[];
  locale: LocaleCode;
  nameRef: RefObject<HTMLInputElement | null>;
  /** On a product page the plate answers itself: its strip runs over the car it
   *  says yes to, and over the year once nothing is left open. */
  answerTo?: (car: Car) => Answer | null;
  /** The way to the shop's chat hangs on it. */
  joined?: boolean;
}) {
  const [car, save] = useCar();
  // "" = the list is open on the best known cars; null = it is closed.
  const [typed, setTyped] = useState<string | null>(null);
  /** The field being written in: the answer never covers it. */
  const [at, setAt] = useState<"car" | "year" | null>(null);
  const plate = useRef<HTMLDivElement | null>(null);
  const list = useRef<HTMLUListElement | null>(null);
  const yearRef = useRef<HTMLInputElement | null>(null);
  /** The car as it was last said: a name that is left unchanged is not said again. */
  const said = useRef("");
  const name = car.name.trim();
  const offered = typed === null ? [] : suggestCars(typed, locale, OFFERED + 1, own).filter((c) => c !== name).slice(0, OFFERED);
  useListInSight(offered.length > 0, plate, list, useStill());
  const answer = at === "car" ? null : (answerTo?.(car) ?? null);
  const whole = answer !== null && !answer.waits && at === null;
  const covers = whole ? "whole" : "car";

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
    // An answer that hangs on the year goes on to it.
    if (answerTo?.(next)?.waits) yearRef.current?.focus();
    else nameRef.current?.blur();
  };
  const leave = (e: FocusEvent) => {
    if (e.relatedTarget instanceof Node && list.current?.contains(e.relatedTarget)) return;
    // The list is already closed when a car was picked from it.
    if (typed !== null && name !== said.current) tell(car);
    setTyped(null);
    setAt((now) => (now === "car" ? null : now));
  };

  return (
    <div ref={plate} className="relative">
      <div
        data-yes={answer?.is === "yes" ? covers : undefined}
        data-unsure={answer?.is === "unsure" ? covers : undefined}
        data-joined={joined || undefined}
        className={cn("lv-plate lv-mine relative flex h-[84px] items-stretch overflow-hidden lg:h-[100px]", readsRtl(locale) && "[--band:right]")}
      >
        <span aria-hidden="true" className="w-4 lg:w-5" />
        <label className="lv-car-field flex min-w-0 flex-1 cursor-text flex-col justify-center px-4 [container-type:inline-size]">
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
              setAt("car");
              e.target.select();
            }}
            onBlur={leave}
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            style={name ? ({ "--ems": lineWidths(name, 1)[0] } as CSSProperties) : undefined}
            className={cn(FIELD, name && "lv-fitted", "placeholder:text-[clamp(15px,4.8vw,20px)] placeholder:font-medium lg:placeholder:text-[25px]")}
          />
        </label>
        <label className="lv-year-field flex w-[var(--year)] shrink-0 cursor-text flex-col justify-center border-s-[2.5px] border-bk-ink px-3 lg:px-4">
          <span className={FIELD_NAME}>{say("year", locale)}</span>
          <input
            ref={yearRef}
            type="text"
            inputMode="numeric"
            value={car.year}
            maxLength={4}
            autoComplete="off"
            enterKeyHint="done"
            placeholder={answer?.years || say("year_hint", locale)}
            onFocus={(e) => {
              setAt("year");
              e.target.select();
            }}
            onBlur={() => setAt((now) => (now === "year" ? null : now))}
            onChange={(e) => {
              const year = latinDigits(e.target.value).replace(/\D/g, "");
              save({ ...car, year });
              // A whole year is an answer: the keyboard gives it room.
              if (year.length === 4) e.target.blur();
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className={cn(FIELD, "tabular-nums placeholder:text-[clamp(14px,4.1vw,16.5px)] lg:placeholder:text-[23px]", answer?.years ? "placeholder:text-[clamp(13px,3.7vw,15px)] placeholder:font-bold placeholder:opacity-100 lg:placeholder:text-[17px]" : "placeholder:font-medium")}
          />
        </label>
        {answer && (
          // It lies over the fields, which still say it all to a screen reader; a tap opens them again.
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => nameRef.current?.focus()}
            className={cn("lv-lid absolute inset-y-0 start-0 flex items-center text-start", answer.is === "yes" ? "ps-4 text-bk-on-primary lg:ps-5" : "text-bk-ink", whole ? "end-0 pe-4 lg:pe-5" : "end-[var(--year)] pe-3")}
          >
            <Said
              sign={answer.is === "yes" ? <Tick className="size-9 lg:size-11" /> : <Unsure locale={locale} />}
              over={answer.over}
              car={answer.car}
              year={whole ? car.year : ""}
              end={whole && <span className="lv-late lv-change font-bold underline underline-offset-4">{say("change", locale)}</span>}
            />
          </button>
        )}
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
  const whose = found[0]?.rank === 2 ? writeCarFits("all", locale) : mine;
  // The shelf that has every part that fits hands its cards over (answer.ts).
  // They follow the typing at a slower step: a card that moves is drawn again.
  const fits = useDeferredValue(found);
  const shelf = useCarAnswer(({ shelves }) => (fits.length > 0 ? Object.keys(shelves).find((id) => fits.every((f) => shelves[id].ids.includes(f.product.id))) : undefined));
  const wall = useCarAnswer(({ shelves }) => (shelf ? shelves[shelf]?.className : undefined));
  useEffect(() => useCarAnswer.setState({ fits: fits.map((f) => f.product.id), from: shelf ?? null }), [fits, shelf]);
  useEffect(() => () => useCarAnswer.setState({ fits: [], from: null }), []);
  // Another car is another answer, read from its start. The browser would keep the
  // card that stood first in view, and hide the parts made for this car before it.
  useLayoutEffect(() => {
    if (rowRef.current) rowRef.current.scrollLeft = 0;
  }, [mine]);
  const lookUp = typed ? `/search?q=${encodeURIComponent(carLabel(typed, locale))}` : "/search";
  /** The shop's lists have nothing for this car: its chat has, or its search. */
  const nothing = typed !== "" && found.length === 0;
  // The button asks what the shopper wants to know, and then says it: how many, and the first of them.
  const label =
    found.length > 0 ? (
      <span key={mine} className="flex w-full items-center gap-2.5">
        <bdi className="lv-count grid h-8 min-w-8 shrink-0 place-items-center rounded-[10px] px-2 text-[18px] font-black leading-none tabular-nums lg:h-9 lg:min-w-9">{found.length}</bdi>{" "}
        <span>{say("so_many", locale)}</span>
        <span aria-hidden="true" className="lv-peek ms-auto flex shrink-0">
          {found.slice(0, PEEK).map(({ product }) => (
            <span key={product.id} className="relative block size-9 overflow-hidden rounded-full bg-bk-surface-alt lg:size-11">
              <Pic src={product.image_url} alt="" sizes="44px" className={isCutOut(product.image_url) ? "p-1" : "!object-cover"} />
            </span>
          ))}
        </span>
      </span>
    ) : (
      <>
        <span data-i18n-field="cta_label_i18n">{cta}</span>
        <Arrow locale={locale} />
      </>
    );
  return (
    <div className={flow(locale)}>
      <div className="lv-ask relative z-[2] mx-auto -mt-16 max-w-[96rem] px-4 lg:-mt-24 lg:px-10">
        <div className="lg:me-auto lg:max-w-3xl">
          <Plate own={own} locale={locale} nameRef={nameRef} />
          <div className="mt-2.5 flex gap-2.5 lg:mt-3">
            {!nothing ? (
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
                <WhatsAppIcon className="size-6 shrink-0" />
                {say("whatsapp", locale)}
                <Arrow locale={locale} />
              </a>
            ) : (
              <StoreLink href={lookUp} className={cn(ACT, FIRST)}>
                <T2Icon name="search" className="h-6 w-6 shrink-0" />
                {say("search", locale)}
                <Arrow locale={locale} />
              </StoreLink>
            )}
            {search && !(nothing && !whatsapp) && (
              <StoreLink href={lookUp} aria-label={say("search", locale)} className={cn("lv-look-up grid w-[60px] shrink-0 place-items-center rounded-2xl lg:w-16", SECOND)}>
                <T2Icon name="search" className="h-6 w-6" />
              </StoreLink>
            )}
          </div>
        </div>
      </div>
      {/* The wall is as wide as the shelf its cards come from. */}
      <div ref={foundRef} data-car-found={found.length > 0 || undefined} className={cn("mx-auto scroll-mt-20 lg:scroll-mt-[104px]", wall ? "w-[min(92rem,calc(100vw_-_2rem))]" : "max-w-[96rem] px-4 lg:px-10")}>
        <div role="status">
          {found.length > 0 && (
            <h2 className={cn("mb-4 mt-8 text-bk-ink lg:mb-6 lg:mt-12", TITLE_BOX, wall && WORDS_EDGE)}>
              <span className="block font-bk-body text-[17px] font-medium leading-[1.5] lg:text-[20px]">{say("fits_on", locale)} </span>
              <bdi className="lv-whose block text-balance font-bk-display font-black" style={{ "--ems": lineWidths(whose, 1)[0] } as CSSProperties}>
                {whose}
              </bdi>
            </h2>
          )}
        </div>
        {found.length > 0 && wall && (
          <>
            <div ref={answerWall} className={wall} />
            {whatsapp && (
              <a {...chat(whatsapp, ask)} className={cn("mt-2.5 flex min-h-[84px] items-center gap-4 rounded-[26px] px-5 font-bk-display lg:mt-4 lg:min-h-[104px] lg:px-9", FIRST)}>
                <span className="flex min-w-0 flex-1 flex-col lg:flex-row lg:items-baseline lg:gap-4">
                  <span className="text-[20px] font-extrabold leading-[1.45] lg:text-[28px]">{say("more", locale)}</span>
                  <span className="text-[15px] font-medium leading-[1.5] lg:text-[19px]">{say("whatsapp", locale)}</span>
                </span>
                <Arrow locale={locale} />
              </a>
            )}
          </>
        )}
        {found.length > 0 && !wall && (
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

/** What the list says to a car: null while there is no car to speak of yet.
 *  Without a list (`null`) only the shop can say it. */
function answerOf(fits: CarFits | null, car: Car, locale: LocaleCode): Answer | null {
  const name = car.name.trim();
  if (!name) return null;
  const yes = { is: "yes", over: say("fits_on", locale), car: carLabel(name, locale), years: "", waits: false } as const;
  const unsure = (over: string, waits: boolean): Answer => ({ ...yes, is: "unsure", over, waits });
  const undated = !/\d{4}/.test(latinDigits(`${name} ${car.year}`));
  // Two letters are not a car yet.
  if (!fits) return name.length > 2 ? unsure(say("we_check", locale), undated) : null;
  const answer = askCarFits(fits, car);
  switch (answer.is) {
    case "fits":
      return yes;
    case "needs_year":
      return { ...yes, years: carYears(answer.fit, locale), waits: true };
    case "other_years":
      return unsure(say("other_years", locale, { years: carYears(answer.fit, locale) }), false);
    case "not_listed":
      return name.length > 2 ? unsure(say("not_listed", locale), undated) : null;
    default:
      return null;
  }
}

/** Right over the page's own button. The plate answers itself: a tick, or a
 *  question mark with the way to the shop's chat hung on it, which is there only
 *  once the list has nothing to say to their car, and never as loud as the
 *  button under it. */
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
  const answer = answerOf(fits, car, locale);
  const mine = written(car, locale);
  const asks = whatsapp !== null && answer?.is === "unsure";
  /** A make alone: its cars on the list are what to write next. */
  const makes = fits ? askCarFits(fits, car) : null;
  const hint = !answer && makes?.is === "needs_model" ? say("needs_model", locale, { car: carLabel(makes.fits[0].car, locale) }) : "";
  // What stands on the plate, in one sentence for a screen reader.
  const sentence = !answer
    ? ""
    : answer.is === "yes"
      ? say(answer.years ? "needs_year" : "fits", locale, { car: answer.years ? answer.car : mine, years: answer.years })
      : [`${mine}:`, fits ? `${answer.over}.` : "", asks ? say("ask_us", locale) : ""].filter(Boolean).join(" ");
  return (
    <div data-answered={answer?.is === "yes" ? "" : undefined} className={flow(locale)}>
      <Plate own={own} locale={locale} nameRef={nameRef} answerTo={(asked) => answerOf(fits, asked, locale)} joined={asks} />
      {asks && (
        <a {...chat(whatsapp, say("ask_product", locale, { product, car: mine }))} className="lv-next flex min-h-[58px] items-center gap-3 px-4 font-bk-display text-[18px] font-extrabold leading-snug text-bk-ink transition-colors duration-bk-fast lg:min-h-16 lg:px-5 lg:text-[21px]">
          <WhatsAppIcon className="size-6 shrink-0" />
          <span data-i18n-field="cta_label_i18n">{cta}</span>
          <Arrow locale={locale} />
        </a>
      )}
      <div role="status">
        {sentence && <span className="sr-only">{sentence}</span>}
        {hint && <p className="mt-3 font-bk-body text-[17px] font-medium leading-[1.7] text-bk-ink">{hint}</p>}
      </div>
      {!fits && !car.name.trim() && <p className="mt-2.5 font-bk-body text-[15px] leading-relaxed text-bk-ink">{say("no_list", locale)}</p>}
      {children}
    </div>
  );
}
