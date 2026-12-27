"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon, WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { focusVariantPicker } from "../../../helpers/variant-store";
import { FillPhoto, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { rememberSize } from "../my-size";
import { tell } from "../tell";
import { BEAR_SHAPE, BLINK, BLINKS, BODY, HEAD, NECK, PHOTOS } from "./bear";
import { FEWEST, MOST, SPAN, agesOf, sizeFor, type SizeUpTo } from "./kid-size";
import { Piece } from "./piece";

/** The arm's picture, in hand spans: how long it is, and where the hand's
 *  own line runs, from the thumb up to the little finger. */
const ARM = { w: 679, h: 312, wide: 2.18, line: 1.7 };

// `--n` is the child's height in hands. The bear is as tall as that, and one
// hand is his height shared among them: the taller he gets, the smaller the
// hands beside him, so both always fit.
const CSS = `
${BLINKS}
@property --n{syntax:"<number>";inherits:true;initial-value:5}
.spans{--full:min(27.5rem,113vw,54svh);--h:calc(var(--full)*(.56 + .44*(var(--n) - ${FEWEST})/${MOST - FEWEST}));--span:calc(var(--h)/var(--n));--line:calc((100vw - var(--h)*.727)*.55);--floor:4.6rem;--wide:89vw;--high:7.75rem;transition:--n .42s cubic-bezier(.3,1.65,.5,1)}
.spans-room{height:calc(var(--full) + var(--floor) + 9.2rem)}
.spans-photo{height:calc((var(--full) + 9.2rem + .8rem)/.745)}
.spans-bear{height:var(--h);aspect-ratio:${BEAR_SHAPE};left:calc(var(--line) - var(--h)*.012);bottom:calc(var(--floor) - var(--h)*.018)}
.spans-head{transform-origin:${NECK}}
.spans-arm{height:var(--span);width:calc(var(--span)*${ARM.wide});left:calc(var(--line) - var(--span)*${ARM.line});bottom:calc(var(--floor) + var(--span)*min(var(--i),var(--n) - 1));transition:transform .3s cubic-bezier(.2,1.5,.5,1);filter:drop-shadow(5px 5px 4px rgb(120 60 0/.4))}
.spans-arm:not([data-in]){transform:translateX(-115%);transition-timing-function:ease-in}
.spans-words{display:contents}
.spans-say .eared{--ear:1.7rem;--in:.7rem}
.spans-pill{height:3.5rem;font-size:1.7rem}
.spans-size{font-size:2.9rem;padding:.17em .66em .21em}
@media (min-width:1024px){
.spans{--full:min(calc(100svh - 9rem),48rem);--line:calc(var(--full)*.205);--floor:calc(var(--full)*.1)}
.spans-room,.spans-photo{height:calc(var(--full) + 6rem)}
.spans{--wide:44vw;--high:calc(var(--full)*.36)}
.spans-words{position:absolute;inset:0 5vw 0 51vw;display:flex;flex-direction:column;justify-content:center;gap:calc(var(--full)*.035)}
.spans-say{gap:calc(var(--full)*.05)}
.spans-say .eared{--ear:.58em;--in:.24em}
.spans-pill{height:calc(var(--full)*.098);font-size:calc(var(--full)*.052)}
.spans-size{font-size:calc(var(--full)*.115)}
.spans-line{font-size:calc(var(--full)*.04)}
}
@media (prefers-reduced-motion:reduce){.spans,.spans-arm{transition:none}}
`;

const HANDS = Array.from({ length: MOST }, (_, i) => i);

export interface Wearable {
  product: SlimProduct;
  sizes: string[];
}

export function HandSpansClient({
  heading,
  start,
  table,
  pieces,
  own,
  number,
  tenantId,
  locale,
}: {
  heading: string;
  /** In spans. */
  start: number;
  table: SizeUpTo[];
  pieces: Wearable[];
  /** The product of the page it stands on, and its sizes. */
  own: { id: string; sizes: { size: string; available: boolean }[] } | null;
  number: string | null;
  tenantId: string;
  locale: LocaleCode;
}) {
  const [n, setN] = useState(start);
  const section = useRef<HTMLElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const rtl = readsRtl(locale);
  const arabic = /\p{Script=Arabic}/u.test(heading);
  const cm = Math.round(n * SPAN);
  const size = sizeFor(cm, table);
  const whole = Math.floor(n);
  const half = n % 1 !== 0;

  const nod = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    head.current?.animate([{ transform: "none" }, { transform: "rotate(-5deg)" }, { transform: "rotate(3deg)" }, { transform: "none" }], { duration: 420, easing: "ease-out" });
  };

  // Seen for the first time, the hands go up his side one after another.
  useEffect(() => {
    const el = section.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const see = new IntersectionObserver(
      ([seen]) => {
        if (!seen.isIntersecting || touched.current) return;
        see.disconnect();
        const steps = [FEWEST, ...HANDS.map((i) => i + 1).filter((k) => k > FEWEST && k < start), start];
        timers = steps.map((k, i) => setTimeout(() => !touched.current && setN(k), i * 330));
      },
      { threshold: 0.5 },
    );
    see.observe(el);
    return () => {
      see.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [start]);

  const go = (to: number) => {
    touched.current = true;
    const next = to > MOST ? FEWEST : Math.max(FEWEST, to);
    setN(next);
    nod();
    rememberSize(tenantId, sizeFor(Math.round(next * SPAN), table));
  };

  const mine = pieces.filter((p) => p.sizes.includes(size)).slice(0, 4);
  const here = own?.sizes.find((s) => s.size === size);
  const tall = tell(locale, `${cm} سم تقريباً`, `About ${cm} cm`, `نزیکەی ${cm} سم`);
  const spans = tell(locale, half ? `${whole} شبر ونص` : `${whole} شبر`, half ? `${whole}½ spans` : `${whole} spans`, half ? `${whole} بست و نیو` : `${whole} بست`);
  const message = tell(locale, `مرحبا، طول طفلي ${cm} سم تقريباً، شنو المقاس اللي يناسبه؟`, `Hi, my child is about ${cm} cm tall. Which size fits?`, `سڵاو، باڵای منداڵەکەم نزیکەی ${cm} سمە، کام قەبارە بۆی دەگونجێت؟`);
  const step = "flex aspect-square h-full items-center justify-center";
  return (
    <section ref={section} data-hand-spans="" className="spans relative overflow-hidden pb-14 text-bk-ink lg:pb-0" style={{ ["--n" as string]: n }}>
      <style href="bk-hand-spans" precedence="bk-sections">{CSS}</style>
      <div className="spans-room relative overflow-hidden bg-[#d98a00]">
        <div className="spans-photo absolute inset-x-0 top-0">
          <ScenePhoto src={`${PHOTOS}/room.webp`} wide={`${PHOTOS}/room-wide.webp`} />
        </div>
        <span aria-hidden="true" className="spans-bear absolute">
          <span className="absolute inset-x-[2%] bottom-[-2.2%] h-[9%] bg-[radial-gradient(50%_50%_at_50%_50%,rgb(110_50_0/.75),rgb(130_60_0/.32)_55%,transparent)]" />
          <Piece part={BODY.play} sizes="(min-width:1024px) 36vw, 80vw" />
          <span ref={head} className="spans-head absolute inset-0">
            <Piece part={HEAD} sizes="(min-width:1024px) 25vw, 56vw" />
            <Piece part={BLINK} sizes="24vw" className="bear-blink opacity-0" />
          </span>
        </span>
        {HANDS.map((i) => (
          <Image
            key={i}
            src={`${PHOTOS}/arm.webp`}
            alt=""
            width={ARM.w}
            height={ARM.h}
            sizes="(min-width:1024px) 24vw, 50vw"
            draggable={false}
            data-in={i < Math.ceil(n) ? "" : undefined}
            className="spans-arm absolute max-w-none"
            style={{ ["--i" as string]: i }}
          />
        ))}
        <button type="button" onClick={() => go(whole + 1)} aria-label={tell(locale, "زيد شبر", "Add a hand", "بستێک زیاد بکە")} className="absolute inset-0 cursor-pointer [-webkit-tap-highlight-color:transparent]" />
      </div>

      <div className="spans-words">
        <h2
          className={cn("pointer-events-none absolute inset-x-0 top-4 px-5 font-bk-display font-black leading-[1.25] lg:static lg:px-0", rtl ? "text-right" : "text-left")}
          style={{ fontSize: largestType(heading, { wide: "var(--wide)", high: "var(--high)", leading: 1.25, stretch: arabic ? 1.08 : 1.13 }), direction: arabic ? "rtl" : "ltr" }}
        >
          {heading}
        </h2>
      <div className="spans-say relative z-[1] -mt-8 flex flex-col items-center gap-7 px-4 lg:mt-0 lg:items-stretch lg:px-0">
        <div className={cn("spans-pill flex items-center rounded-full bg-[#4a1c00] font-bk-display font-black text-[#ffe9a8] lg:self-start", rtl && "flex-row-reverse lg:self-end")}>
          <button type="button" disabled={n <= FEWEST} onClick={() => go(n - 0.5)} aria-label={tell(locale, "أقصر", "Shorter", "کورتتر")} className={cn(step, "disabled:opacity-40", PRESSABLE)}>
            <MaterialIcon name="remove" className="text-3xl" />
          </button>
          <output className={cn("min-w-[5.6em] whitespace-nowrap text-center leading-none", rtl && "[direction:rtl]")}>{spans}</output>
          <button type="button" disabled={n >= MOST} onClick={() => go(n + 0.5)} aria-label={tell(locale, "أطول", "Taller", "درێژتر")} className={cn(step, "disabled:opacity-40", PRESSABLE)}>
            <MaterialIcon name="add" className="text-3xl" />
          </button>
        </div>
        <div className={cn("flex w-full items-center justify-between gap-4 lg:justify-start lg:gap-8", rtl && "flex-row-reverse")}>
          <p className={cn("spans-line text-lg font-semibold leading-snug", rtl ? "text-right [direction:rtl]" : "text-left")}>
            <span className="block">{tall}</span>
            <span className="block">{agesOf(size) ? tell(locale, "يلبس لبس عمر", "Wears clothes for age", "جلی تەمەنی") : tell(locale, "مقاسه", "Wears size", "قەبارەکەی")}</span>
          </p>
          <output className="spans-size eared whitespace-nowrap rounded-full bg-bk-primary font-bk-display font-black leading-none text-bk-on-primary" dir="ltr">
            {size}
          </output>
        </div>
        {here ? (
          here.available ? (
            <button type="button" onClick={() => own && focusVariantPicker(own.id)} className={cn("inline-flex h-14 items-center rounded-full bg-bk-primary px-8 text-lg font-bold text-bk-on-primary lg:h-16 lg:self-start lg:px-11 lg:text-xl", rtl && "lg:self-end", PRESSABLE)}>
              {tell(locale, "موجود، اختاريه", "In stock, pick it", "هەیە، هەڵیبژێرە")}
            </button>
          ) : null
        ) : null}
        {here?.available ? null : mine.length > 0 ? (
          <ul className={cn("grid w-full grid-cols-4 gap-2.5 lg:w-[min(100%,calc(var(--full)*.62))] lg:gap-4", rtl && "[direction:rtl] lg:self-end")}>
            {mine.map(({ product: p }) => (
              <li key={p.id}>
                <StoreLink href={p.href} aria-label={p.name} className={cn("relative block aspect-[3/4] overflow-hidden rounded-2xl bg-bk-surface-alt lg:rounded-3xl lg:shadow-[0_0_0_4px_#fff6dc]", PRESSABLE)}>
                  {p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 10vw, 23vw" />}
                </StoreLink>
              </li>
            ))}
          </ul>
        ) : (
          number && (
            <a
              href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("inline-flex h-14 items-center gap-2 rounded-full bg-bk-primary px-7 text-lg font-bold text-bk-on-primary lg:self-start", rtl && "flex-row-reverse lg:self-end", PRESSABLE)}
            >
              <WhatsAppIcon className="h-5 w-5 shrink-0" shadow={false} />
              {tell(locale, "اسألينا عن مقاسه", "Ask us about the size", "دەربارەی قەبارەکەی بپرسە")}
            </a>
          )
        )}
      </div>
      </div>
    </section>
  );
}
