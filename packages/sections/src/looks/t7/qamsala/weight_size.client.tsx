"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { focusVariantPicker } from "../../../helpers/variant-store";
import { FillPhoto, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { rememberSize, useMySize } from "../my-size";
import { tell } from "../tell";
import { HEAVIEST, LIGHTEST, plainSize, sizeFor, weightFor, type SizeUpTo } from "./sizes";
import { PHOTOS } from "./zip";

/** One kilo on the dial, in degrees. */
const KILO = 3.6;
const TENS = Array.from({ length: (HEAVIEST - LIGHTEST) / 10 + 1 }, (_, i) => LIGHTEST + i * 10);
const KILOS = Array.from({ length: HEAVIEST - LIGHTEST + 1 }, (_, i) => LIGHTEST + i);
const within = (kg: number) => Math.min(HEAVIEST, Math.max(LIGHTEST, kg));

// The section is the photo itself, so its parts lie on it in hundredths of
// its width: the window of the scale, the rubber under it, the empty floor.
const CSS = `
.weigh{container-type:inline-size;aspect-ratio:1536/2736}
.weigh-title{--weigh-wide:88cqw;--weigh-high:48cqw}
.weigh-dial{left:48.95%;top:46.1%;width:41cqw}
.weigh-title{inset:0 5cqw auto;height:29.5%}
.weigh-found{left:9.5cqw;right:12cqw;top:62.2%;height:25%}
.weigh-label{border-style:solid;border-width:0;border-image:url(${PHOTOS}/label.webp) 0 64 fill/0 1.15em/0 stretch;filter:drop-shadow(0 3px 5px rgb(0 0 0/.5));color:#0b0d12}
@keyframes weigh-sewn{0%{transform:scale(.86) rotate(-3deg)}60%{transform:scale(1.05) rotate(1deg)}100%{transform:none}}
.weigh-label{animation:weigh-sewn .38s ease-out}
@media (min-width:768px){
.weigh{aspect-ratio:2736/1536}
.weigh-dial{left:33.7%;top:50.65%;width:19.6cqw}
.weigh-title{inset:11% 5cqw auto 58cqw;height:41%;--weigh-wide:36cqw;--weigh-high:22cqw}
.weigh-found{left:58cqw;right:5cqw;top:55%;height:36%}
}
@media (prefers-reduced-motion:reduce){.weigh-label{animation:none}}
`;

export interface Piece {
  product: SlimProduct;
  sizes: string[];
}

export function WeightSizeClient({
  heading,
  result,
  start,
  table,
  pieces,
  own,
  number,
  tenantId,
  locale,
}: {
  heading: string;
  result: string;
  start: number;
  table: SizeUpTo[];
  pieces: Piece[];
  /** The product of the page it stands on, and its sizes. */
  own: { id: string; sizes: { size: string; available: boolean }[] } | null;
  number: string | null;
  tenantId: string;
  locale: LocaleCode;
}) {
  const known = useMySize(tenantId);
  const [kg, setKg] = useState(within(start));
  const section = useRef<HTMLElement>(null);
  const disc = useRef<SVGGElement>(null);
  const dial = useRef({ at: within(start), speed: 0, goal: within(start), held: false, frame: 0, before: 0 });
  const finger = useRef<{ x: number; t: number; speed: number; way: number } | null>(null);
  const touched = useRef(false);
  const rtl = readsRtl(locale);
  const arabic = /\p{Script=Arabic}/u.test(heading);
  const size = sizeFor(kg, table);
  const unit = tell(locale, "كغ", "kg", "کگم");

  const show = useCallback(() => {
    const d = dial.current;
    if (disc.current) disc.current.style.transform = `rotate(${(-(d.at - LIGHTEST) * KILO).toFixed(2)}deg)`;
    setKg(Math.round(within(d.at)));
  }, []);

  /** Turns to its goal like a scale somebody stepped on: past it, back, still. */
  const swing = useCallback(() => {
    const d = dial.current;
    if (d.frame) return;
    d.before = performance.now();
    const step = (now: number) => {
      d.frame = 0;
      let left = Math.min(0.05, (now - d.before) / 1000 || 0.016);
      d.before = now;
      for (; left > 0; left -= 1 / 120) {
        d.speed += ((d.goal - d.at) * 70 - d.speed * 8.5) / 120;
        d.at += d.speed / 120;
      }
      const still = d.held || (Math.abs(d.goal - d.at) < 0.04 && Math.abs(d.speed) < 0.3);
      if (still && !d.held) d.at = d.goal;
      show();
      if (!still) d.frame = requestAnimationFrame(step);
    };
    d.frame = requestAnimationFrame(step);
  }, [show]);

  const turnTo = useCallback(
    (to: number) => {
      dial.current.goal = Math.round(within(to));
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        dial.current.at = dial.current.goal;
        show();
      } else swing();
    },
    [show, swing],
  );

  // Seen for the first time, somebody seems to step on it; whoever weighed
  // himself before finds it on his own size.
  const before = known ? weightFor(known, table) : null;
  const first = before ?? within(start);
  useEffect(() => {
    const el = section.current;
    const d = dial.current;
    if (!el || touched.current) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const see = new IntersectionObserver(
      ([seen]) => {
        if (!seen.isIntersecting || touched.current) return;
        see.disconnect();
        if (!calm) d.at = LIGHTEST;
        turnTo(first);
      },
      { threshold: 0.45 },
    );
    see.observe(el);
    return () => see.disconnect();
  }, [first, turnTo]);
  useEffect(() => {
    const d = dial.current;
    return () => cancelAnimationFrame(d.frame);
  }, []);

  const settle = (to: number) => {
    touched.current = true;
    turnTo(to);
    rememberSize(tenantId, sizeFor(Math.round(within(to)), table));
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    touched.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = e.currentTarget.getBoundingClientRect();
    // Under the middle a dial goes the other way.
    finger.current = { x: e.clientX, t: e.timeStamp, speed: 0, way: e.clientY > box.top + box.height * 0.62 ? 1 : -1 };
    dial.current.held = true;
    dial.current.speed = 0;
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    if (!f) return;
    const round = (e.currentTarget.clientWidth / 2) * 0.86;
    const by = (((e.clientX - f.x) * f.way) / round / Math.PI) * (180 / KILO);
    const dt = Math.max(1, e.timeStamp - f.t);
    f.speed += ((by / dt) * 1000 - f.speed) * 0.4;
    f.x = e.clientX;
    f.t = e.timeStamp;
    const d = dial.current;
    d.at = Math.min(HEAVIEST + 1.5, Math.max(LIGHTEST - 1.5, d.at + by));
    show();
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    if (!f) return;
    finger.current = null;
    const d = dial.current;
    d.held = false;
    // Thrown, it runs on a little.
    const run = e.timeStamp - f.t > 90 ? 0 : f.speed;
    d.speed = run * 0.6;
    settle(d.at + run * 0.16);
  };
  const key = (e: KeyboardEvent) => {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (!by) return;
    e.preventDefault();
    settle(dial.current.goal + by);
  };

  // On a product that has his size there is nothing else to show him.
  const mine = pieces.filter((p) => p.sizes.includes(size)).slice(0, 4);
  const here = own?.sizes.find((s) => plainSize(s.size) === plainSize(size));
  const message = tell(locale, `مرحبا، وزني ${kg} كغ، شنو المقاس اللي يناسبني؟`, `Hi, I weigh ${kg} kg. Which size suits me?`, `سڵاو، کێشم ${kg} کگمە، کام قەبارە بۆم دەگونجێت؟`);
  return (
    <section ref={section} data-weight-size="" className="weigh relative w-full overflow-hidden bg-[#0644e7] text-[#f7f9ff]">
      <style href="bk-weight-size" precedence="bk-sections">{CSS}</style>
      <ScenePhoto src={`${PHOTOS}/scale.webp`} wide={`${PHOTOS}/scale-wide.webp`} wideFrom={768} />
      <div className={cn("weigh-title absolute flex items-end md:items-center", rtl ? "justify-end text-right" : "justify-start text-left")}>
        <h2
          className="w-full text-balance font-bk-display font-black leading-[1.18]"
          style={{ fontSize: largestType(heading, { wide: "var(--weigh-wide)", high: "var(--weigh-high)", leading: 1.18, stretch: arabic ? 1 : 1.2 }), direction: arabic ? "rtl" : "ltr" }}
        >
          {heading}
        </h2>
      </div>

      <div
        role="slider"
        tabIndex={0}
        aria-label={tell(locale, "وزنك", "Your weight", "کێشت")}
        aria-valuemin={LIGHTEST}
        aria-valuemax={HEAVIEST}
        aria-valuenow={kg}
        aria-valuetext={`${kg} ${unit}, ${result} ${size}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
        className="weigh-dial absolute aspect-square -translate-x-1/2 -translate-y-1/2 cursor-grab touch-pan-y select-none rounded-full outline-offset-4 active:cursor-grabbing"
      >
        <svg viewBox="-100 -100 200 200" aria-hidden="true" className="absolute inset-0 h-full w-full mix-blend-multiply">
          <g ref={disc} style={{ transform: `rotate(${(-(kg - LIGHTEST) * KILO).toFixed(2)}deg)` }}>
            {KILOS.map((n) => (
              <line key={n} y1={-95} y2={n % 10 === 0 ? -82 : n % 5 === 0 ? -86 : -89} stroke="#0b0d12" strokeWidth={n % 10 === 0 ? 2.6 : 1.3} transform={`rotate(${(n - LIGHTEST) * KILO})`} />
            ))}
            {TENS.map((n) => (
              <text key={n} y={-64} textAnchor="middle" fontSize={15.5} fill="#0b0d12" transform={`rotate(${(n - LIGHTEST) * KILO})`} className="font-bk-display font-black">
                {n}
              </text>
            ))}
          </g>
          <path d="M-6-99h12L0-76Z" fill="#e1101f" />
        </svg>
        <p aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center font-bk-display font-black leading-none text-[#0b0d12]">
          <span className="text-[14.5cqw] tabular-nums md:text-[7cqw]">{kg}</span>
          <span className="text-[4cqw] md:text-[1.9cqw]">{unit}</span>
        </p>
      </div>

      <div className="weigh-found absolute flex flex-col justify-between">
        <p className={cn("flex items-center justify-between gap-3 md:justify-start md:gap-6", rtl && "flex-row-reverse")}>
          <span className="text-[5cqw] font-bold leading-tight md:text-[2.1cqw]">{result}</span>
          <output className="block">
            <span key={size} className="weigh-label flex h-[12.5cqw] min-w-[36cqw] items-center justify-center px-[7cqw] font-bk-display text-[8.4cqw] font-black leading-none md:h-[6.4cqw] md:min-w-[17cqw] md:px-[3.4cqw] md:text-[4.6cqw]" dir="ltr">
              {size}
            </span>
          </output>
        </p>
        {own ? (
          <div className={cn("flex items-center gap-3", rtl && "flex-row-reverse")}>
            {here?.available ? (
              <button type="button" onClick={() => focusVariantPicker(own.id)} className={cn("inline-flex h-12 items-center rounded-full bg-[#f7f9ff] px-6 font-bold text-[#0a2fd6] md:h-16 md:px-10 md:text-xl", PRESSABLE)}>
                {tell(locale, "موجود، اختاره", "In stock, pick it", "هەیە، هەڵیبژێرە")}
              </button>
            ) : (
              <p className="text-[4.4cqw] font-semibold md:text-[1.7cqw]">{tell(locale, "ماكو هالمقاس بهالقطعة هسه", "This piece is out of that size now", "ئێستا ئەم قەبارەیە لەم پارچەیەدا نییە")}</p>
            )}
          </div>
        ) : null}
        {here?.available ? null : mine.length > 0 ? (
          <ul className={cn("grid grid-cols-4 gap-[1.6cqw] md:gap-[1cqw]", rtl && "[direction:rtl]")}>
            {mine.map(({ product: p }) => (
              <li key={p.id}>
                <StoreLink href={p.href} aria-label={p.name} className={cn("relative block aspect-[3/4] overflow-hidden rounded-[2cqw] bg-[#0a2fd6] md:rounded-[1cqw]", PRESSABLE)}>
                  {p.image && <FillPhoto src={p.image} sizes="(min-width:768px) 9vw, 20vw" />}
                </StoreLink>
              </li>
            ))}
          </ul>
        ) : (
          number &&
          !own && (
            <a
              href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("inline-flex h-14 items-center justify-center gap-2 rounded-full bg-[#f7f9ff] px-7 text-lg font-bold text-[#0a2fd6]", rtl && "flex-row-reverse", PRESSABLE)}
            >
              <WhatsAppIcon className="h-5 w-5 shrink-0" shadow={false} />
              {tell(locale, "اسألنا عن مقاسك", "Ask us about your size", "دەربارەی قەبارەکەت بپرسە")}
            </a>
          )
        )}
      </div>
    </section>
  );
}
