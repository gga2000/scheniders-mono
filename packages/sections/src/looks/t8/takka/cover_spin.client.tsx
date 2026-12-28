"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { emWidth, widestWord } from "../../t3/mist/letters";
import { FillPhoto, LookPrice, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { Name } from "../name";
import { say } from "../say";
import { useAddProducts } from "../../t3/use-add";
import { clock, useNow } from "../clock";
import { DEEP, glow, RIM, TALL } from "./phone-body";
import { around, makeSpin, type Spin } from "./spin";
import type { Tone } from "./tone-names";
import { TONE_CSS, useWorn } from "./tones";

export interface Cover {
  word: string;
  image: string;
  tone: Tone;
  product: SlimProduct | null;
}

/** The rim's own colour in each cover, as red, green and blue. */
const RIM_COLOUR: Record<Tone, readonly [number, number, number]> = {
  pink: [236, 116, 150],
  butter: [230, 192, 112],
  lilac: [186, 152, 208],
  mint: [150, 205, 180],
  tomato: [232, 78, 46],
};

const CSS = `${TONE_CSS}
.spin-stage{--high:max(31rem,min(100svh - var(--above,2.25rem),54rem));--foot:max(5.6rem,13svh);--ph:min(53svh,80svh - 11.6rem,120vw,33rem);--free:calc(var(--high) - var(--foot) - var(--ph) - 4.2rem);--side:calc((100vw - var(--ph) / ${TALL / 100}) / 2 - 1.4rem)}
@media (min-width:1024px){.spin-stage{--high:max(33rem,min(100svh - var(--above,2.25rem),58rem));--foot:8svh;--ph:min(74svh,38vw,44rem);--tallest:30svh;--room:calc(73vw - var(--ph) / ${TALL / 50} - max(3rem,50vw - 43rem) - 2.5rem)}}
@media (min-width:1024px) and (max-height:640px){.spin-stage{--tallest:25svh}}
.spin-phone{container-type:inline-size;height:var(--ph);width:calc(var(--ph) / ${TALL / 100});perspective:calc(var(--ph) * 2.6);animation:spin-float 5.5s ease-in-out infinite alternate}
.spin-body,.spin-body *{transform-style:preserve-3d}
.spin-body{position:absolute;inset:0;will-change:transform}
.spin-body>*{position:absolute;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.spin-face{inset:0;border-radius:18.8cqw}
.spin-face *{transform-style:flat}
.spin-back{transform:translateZ(${DEEP / 2}cqw)}
.spin-screen{transform:rotateY(180deg) translateZ(${DEEP / 2}cqw)}
.spin-rim{left:50%;top:50%;height:${DEEP}cqw;background-image:linear-gradient(rgb(0 0 0/.3),rgb(0 0 0/0) 22%,rgb(255 255 255/.26) 44%,rgb(255 255 255/.06) 68%,rgb(0 0 0/.26))}
.spin-shade{will-change:transform;filter:blur(calc(var(--ph) / 15))}
.spin-word{animation:spin-word 620ms cubic-bezier(.2,1.5,.4,1) backwards}
.spin-foot{animation:spin-foot 420ms cubic-bezier(.2,.75,.2,1) backwards}
@keyframes spin-float{from{translate:0 -.7%}to{translate:0 .9%}}
@keyframes spin-word{from{opacity:0;scale:.72;translate:0 22%}45%{opacity:1}}
@keyframes spin-foot{from{opacity:0;translate:0 .6rem}}
@media (prefers-reduced-motion:reduce){.spin-phone,.spin-word,.spin-foot{animation:none}}
`;

/** As big as each word's own letters allow: between the bar and the phone, or
 *  on a computer beside the phone, from the page's edge to it. A mark over the
 *  letters («ّ») needs room of its own. */
const wordSize = (word: string) => {
  const em = Math.max(emWidth(word), 1.5) * 0.98;
  const marked = /[\u064b-\u0652]/.test(word);
  return {
    "--word": `min(${(86 / em).toFixed(2)}vw,var(--free) / ${marked ? 1.27 : 1.12},11rem)`,
    "--word-wide": `min(${(44 / em).toFixed(2)}vw,var(--room) / ${em.toFixed(2)},var(--tallest) * ${marked ? 0.87 : 1},${marked ? 17.5 : 20}rem)`,
  } as CSSProperties;
};

export function CoverSpinClient({
  heading,
  spin,
  covers,
  button,
  shop,
  tintPage,
  locale,
}: {
  heading: string;
  spin: string;
  covers: Cover[];
  button: { label: string; href: string } | null;
  shop: string;
  tintPage: boolean;
  locale: LocaleCode;
}) {
  const [on, setOn] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const latest = useRef(covers);
  const [phone] = useState(() => makeSpin(() => latest.current.length, (angle, i) => drawPhone(body.current, shade.current, angle, latest.current[i]?.tone ?? "pink"), setOn));
  const rtl = readsRtl(locale);
  const worn = covers[on] ?? covers[0];

  useEffect(() => phone.start(), [phone]);
  useEffect(() => {
    latest.current = covers;
    phone.refresh();
  }, [phone, covers]);

  useEffect(() => {
    useWorn.setState({ tone: tintPage && worn ? worn.tone : null });
    return () => useWorn.setState({ tone: null });
  }, [tintPage, worn]);

  if (!worn) return null;
  return (
    // `data-worn` dresses the whole page (./tones).
    <section data-worn={tintPage ? worn.tone : undefined} data-cover-spin="" className="bg-bk-surface text-[var(--tk-ink,var(--bk-ink))]">
      <style href="bk-cover-spin" precedence="bk-sections">{CSS}</style>
      {/* A thumb often begins its push on the samples or a word: the whole stage listens. */}
      <div
        className="spin-stage relative h-[var(--high)] touch-pan-y touch-pinch-zoom select-none overflow-hidden"
        onPointerDown={phone.onPointerDown}
        onPointerMove={phone.onPointerMove}
        onPointerUp={phone.onPointerUp}
        onPointerCancel={phone.onPointerCancel}
      >
        <div aria-hidden="true" className="tk-lit absolute inset-0">
          <ScenePhoto src="/example-products/looks/t8_takka/studio.webp" wide="/example-products/looks/t8_takka/studio-wide.webp" priority className="object-[50%_100%]" />
        </div>

        {/* On a phone each part has its own place round the phone; on a
            computer they stand together in the free half. */}
        <div className={cn("contents lg:absolute lg:inset-y-0 lg:flex lg:w-1/2 lg:flex-col lg:justify-center lg:pt-16", rtl ? "lg:right-0 lg:pr-[max(3rem,calc(50%-43rem))] lg:text-right" : "lg:left-0 lg:pl-[max(3rem,calc(50%-43rem))] lg:text-left")}>
          <h1
            style={{ "--beside": `min(1.35rem,var(--side) / ${(widestWord(heading) * 0.9).toFixed(2)})` } as CSSProperties}
            className={cn("absolute top-[46%] w-min text-[length:var(--beside)] font-bold leading-[1.3] lg:static lg:mb-[1.5svh] lg:w-auto lg:text-3xl", rtl ? "left-[max(1rem,50%-13rem)] text-right" : "right-[max(1rem,50%-13rem)] text-left")}
          >
            {heading}
          </h1>
          <p
            key={on}
            aria-live="polite"
            style={wordSize(worn.word)}
            className={cn("spin-word absolute inset-x-0 bottom-[calc(var(--foot)+var(--ph))] whitespace-nowrap text-center font-bk-display text-[length:var(--word)] font-extrabold leading-[1.2] lg:static lg:text-[length:var(--word-wide)] lg:leading-[1.28]", rtl ? "lg:text-right" : "lg:text-left")}
          >
            {worn.word}
          </p>
          <Foot key={`foot-${on}`} cover={worn} button={button} locale={locale} rtl={rtl} />
          <Samples covers={covers} on={on} onPick={phone.wear} rtl={rtl} />
        </div>

        <div className={cn("absolute bottom-[var(--foot)] left-1/2 -translate-x-1/2", rtl ? "lg:left-[27%]" : "lg:left-[73%]")}>
          <SpinningPhone phone={phone} body={body} shade={shade} covers={covers} on={on} shop={shop} label={heading} spin={spin} locale={locale} />
        </div>

      </div>
    </section>
  );
}

/** The phone, the light on it and its shadow, turned by this many degrees. */
function drawPhone(body: HTMLElement | null, shade: HTMLElement | null, angle: number, tone: Tone) {
  if (!body || !shade) return;
  const phi = (angle * Math.PI) / 180;
  body.style.transform = `rotateX(4deg) rotateY(${angle.toFixed(2)}deg)`;
  body.style.setProperty("--shine", `${((around(angle + 180, 360) - 180) * 1.7).toFixed(1)}%`);
  shade.style.transform = `translate(13%,6%) scaleX(${(Math.abs(Math.cos(phi)) + (DEEP / 100) * Math.abs(Math.sin(phi))).toFixed(3)})`;
  const rim = body.querySelectorAll<HTMLElement>(".spin-rim");
  RIM.forEach((strip, i) => {
    const light = glow(strip.turn, angle);
    if (light === null || !rim[i]) return;
    const dark = 0.5 + Math.min(light, 0.72) * 0.75;
    const white = Math.max(0, light - 0.62) * 0.9;
    const [r, g, b] = RIM_COLOUR[tone].map((c) => Math.round(Math.min(255, c * dark + (255 - c * dark) * white)));
    rim[i].style.backgroundColor = `rgb(${r} ${g} ${b})`;
  });
}

function SpinningPhone({
  phone,
  body,
  shade,
  covers,
  on,
  shop,
  label,
  spin,
  locale,
}: {
  phone: Spin;
  body: RefObject<HTMLDivElement | null>;
  shade: RefObject<HTMLDivElement | null>;
  covers: Cover[];
  on: number;
  shop: string;
  label: string;
  spin: string;
  locale: LocaleCode;
}) {
  return (
    <div className="relative">
      <div ref={shade} aria-hidden="true" className="spin-shade absolute inset-0 rounded-[calc(var(--ph)/11)] bg-[color-mix(in_srgb,var(--tk-deep)_72%,#000)] opacity-50" />
      <TurnMark label={spin} rtl={readsRtl(locale)} />
      <div className="spin-phone relative">
        <div ref={body} aria-hidden="true" className="spin-body">
          <div className="spin-face spin-back">
            {covers.map((c, i) => (
              // Every cover waits in place, so none has to load while the phone turns.
              <span key={i} className={cn("absolute inset-0", i !== on && "invisible")}>
                <FillPhoto src={c.image} sizes="(min-width:1024px) 330px, 52vw" priority={i === 0} className="object-fill" />
                <span className="absolute inset-0 bg-[linear-gradient(105deg,transparent_36%,rgb(255_255_255/.38)_48%,rgb(255_255_255/.08)_56%,transparent_64%)] bg-[length:240%_100%] bg-no-repeat [background-position:calc(50%+var(--shine,0%))_0]" style={{ maskImage: `url(${c.image})`, WebkitMaskImage: `url(${c.image})`, maskSize: "100% 100%", WebkitMaskSize: "100% 100%" }} />
              </span>
            ))}
          </div>
          <div className="spin-face spin-screen overflow-hidden bg-[var(--tk-light)]">
            <LockScreen shop={shop} locale={locale} />
          </div>
          {RIM.map((strip) => (
            <span
              key={strip.turn}
              className="spin-rim"
              style={{ width: `${strip.wide.toFixed(2)}cqw`, transform: `translate(-50%,-50%) translate(${strip.x.toFixed(2)}cqw,${strip.y.toFixed(2)}cqw) rotateZ(${strip.turn}deg) rotateX(90deg)` }}
            />
          ))}
        </div>
      </div>
      {/* The hand takes a wider place than the phone itself. */}
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={covers.length}
        aria-valuenow={on + 1}
        aria-valuetext={covers[on]?.word}
        onKeyDown={phone.onKeyDown}
        className="absolute -inset-x-16 -inset-y-4 cursor-grab outline-offset-[-1rem] active:cursor-grabbing lg:-inset-x-40"
      />
    </div>
  );
}

/** A ring on the floor under the phone, open where its two arrows point. */
function TurnMark({ label, rtl }: { label: string; rtl: boolean }) {
  // Its word ends where the phone begins, on the side the samples leave free.
  const em = Math.max(emWidth(label) * 0.9, 1);
  return (
    <span aria-hidden="true" className="absolute inset-x-[-34%] bottom-[-3.4%] flex flex-col items-center">
      <svg viewBox="0 0 300 74" className="w-full overflow-visible" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M44 52C22 44 10 35 10 26 10 14 38 5 78 1.5M256 52c22-8 34-17 34-26 0-12-28-21-68-24.5" opacity=".75" />
        <path d="M49 40 45 52.4 32 55M251 40l4 12.4 13 2.6" opacity=".75" />
      </svg>
      {label && (
        <span
          style={{ "--turn": `min(1rem,var(--ph) * ${((rtl ? 0.14 : 0.118) / em).toFixed(4)})`, "--turn-wide": `min(1.125rem,var(--ph) * ${(0.106 / em).toFixed(4)})` } as CSSProperties}
          className={cn("absolute bottom-full whitespace-nowrap text-[length:var(--turn)] font-bold lg:text-[length:var(--turn-wide)]", rtl ? "left-[3%] lg:left-[7%]" : "right-[3%] lg:right-[2%]")}
        >
          {label}
        </span>
      )}
    </span>
  );
}

/** What the phone shows when it faces the shopper: the hour, and the shop. */
function LockScreen({ shop, locale }: { shop: string; locale: LocaleCode }) {
  const now = useNow();
  const day = now ? new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "ar-IQ-u-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(now) : "";
  return (
    <span className="absolute inset-[3.4cqw] flex flex-col items-center overflow-hidden rounded-[15.6cqw] bg-[linear-gradient(165deg,var(--tk-light),var(--tk-deep)_78%)] text-[#fff5f9] ring-[2.6cqw] ring-inset ring-[#0d0a0c]">
      <span className="mt-[7cqw] h-[7.4cqw] w-[26cqw] rounded-full bg-[#0d0a0c]" />
      <span className="mt-[13cqw] text-[6.4cqw] font-semibold leading-none">{day}</span>
      <span className="font-bk-display text-[29cqw] font-extrabold leading-[1.1] tabular-nums [direction:ltr]">{clock(now)}</span>
      <span translate="no" className="mb-[20cqw] mt-auto max-w-[78cqw] rounded-full bg-[#fff5f9]/25 px-[7cqw] py-[3.4cqw] font-bk-display text-[8.5cqw] font-bold leading-[1.3]">
        <Name locale={locale}>{shop}</Name>
      </span>
      <span className="absolute bottom-[6.5cqw] h-[1.8cqw] w-[36cqw] rounded-full bg-[#fff5f9]/90" />
    </span>
  );
}

/** Five rounds of the covers themselves. They stand over the wide place where the hand takes the phone. */
function Samples({ covers, on, onPick, rtl }: { covers: Cover[]; on: number; onPick: (cover: number) => void; rtl: boolean }) {
  return (
    <div className={cn("absolute top-[55%] z-10 flex -translate-y-1/2 flex-col gap-2.5 lg:static lg:mt-[min(3.5rem,6svh)] lg:translate-y-0 lg:flex-row lg:gap-5", rtl ? "right-[max(.875rem,50%-13rem)] lg:flex-row-reverse" : "left-[max(.875rem,50%-13rem)]")}>
      {covers.map((c, i) => (
        <button
          key={i}
          type="button"
          onClick={() => onPick(i)}
          aria-label={c.word}
          aria-pressed={i === on}
          className={cn("relative h-12 w-12 overflow-hidden rounded-full ring-[3px] transition-[box-shadow,scale] duration-300 lg:h-[min(5rem,11svh)] lg:w-[min(5rem,11svh)]", i === on ? "scale-110 ring-white" : "ring-white/35")}
        >
          <span className="pointer-events-none absolute inset-0 scale-[1.6]">
            <FillPhoto src={c.image} sizes="140px" className="object-[50%_78%]" />
          </span>
        </button>
      ))}
    </div>
  );
}

/** What the phone has on, its price, and the way to it. */
function Foot({ cover, button, locale, rtl }: { cover: Cover; button: { label: string; href: string } | null; locale: LocaleCode; rtl: boolean }) {
  const add = useAddProducts();
  const [added, setAdded] = useState(false);
  const p = cover.product;
  const pill = cn("inline-flex min-h-[3.25rem] shrink-0 items-center gap-2 rounded-full bg-[var(--tk-ink,var(--bk-ink))] px-[clamp(1.1rem,5.8vw,1.5rem)] text-base font-bold text-[var(--tk-light,var(--bk-surface))] lg:min-h-16 lg:px-6 lg:text-xl xl:px-9", PRESSABLE);
  const box = cn("spin-foot absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-4 px-5 pb-[max(1rem,2.6svh)] lg:static lg:mt-[min(1.5rem,3svh)] lg:flex-wrap lg:justify-start lg:gap-x-6 lg:p-0 xl:gap-x-10", rtl ? "text-right [direction:rtl]" : "text-left");
  if (!p) {
    return button ? (
      <div className={cn(box, "justify-center")}>
        <StoreLink href={button.href} className={pill}>{button.label}</StoreLink>
      </div>
    ) : null;
  }
  return (
    <div className={box}>
      <StoreLink href={p.href} className="min-w-0">
        <Name locale={locale} className="text-[0.95rem] font-semibold leading-snug lg:text-xl">{p.name}</Name>
        <LookPrice product={{ price: p.price, compare_at_price: p.compare }} locale={locale} className="font-bk-display text-[length:min(1.7rem,7vw)] font-extrabold leading-tight lg:text-4xl xl:text-5xl" />
      </StoreLink>
      {p.quick ? (
        <button
          type="button"
          className={pill}
          onClick={() => {
            add([p]);
            setAdded(true);
          }}
        >
          <MaterialIcon name={added ? "check" : "add_shopping_cart"} className="text-xl" />
          {added ? say(locale, "صار بالسلة", "In the bag", "لە سەبەتەدایە") : say(locale, "ضيفه", "Add", "زیادی بکە")}
        </button>
      ) : (
        <StoreLink href={p.href} className={pill}>
          {say(locale, "اختار موبايلك", "Pick your phone", "مۆبایل هەڵبژێرە")}
          <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-xl max-[340px]:!hidden" />
        </StoreLink>
      )}
    </div>
  );
}
