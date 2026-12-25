"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, ScenePhoto, say, type SlimProduct } from "../shared";
import { useAddProducts } from "../use-add";
import type { Drop } from "./drops";
import { blockWidth, emWidth, shorten, widestWord } from "./letters";
import { COVERED_AT, MIST_H, MIST_W, NOZZLE, useMist } from "./mist.client";

const PHOTOS = "/example-products/looks/t3_mist";

export type BottlePerfume = SlimProduct & {
  /** Ids of the drops this perfume answers to. */
  drops: string[];
};

// Everything in the scene is measured in --u, a hundredth of the width the
// bottle was photographed at, so the bottle, its label, the pump and the
// nozzle stay together at every size. A phone gets the scene as wide as
// itself; anything wider gets it as tall as the window.
const CSS = `
.pb{--u:10.977vw;--side:calc(var(--u)*4);position:relative;isolation:isolate;overflow:hidden;height:calc(var(--u)*26.32);background:#a8671f;color:#2b1505}
.pb-wall{position:absolute;inset:0;z-index:-1}
.pb-box{position:absolute;left:calc(var(--u)*.849);top:calc(var(--u)*6.839);width:calc(var(--u)*7.4);height:calc(var(--u)*15.85)}
.pb-card{position:absolute;left:calc(var(--u)*.46);top:calc(var(--u)*1.72);width:calc(var(--u)*3.96)}
.pb-words{position:absolute;right:calc(var(--u)*.44);top:calc(var(--u)*1.66);width:var(--side)}
.pb-name{font-size:min(calc(var(--u)*var(--s)),calc(var(--side)*var(--k)))}
.pb-mist{--w:11.6;position:absolute;left:calc(var(--u)*(2.72 - ${NOZZLE.x}*var(--w)));top:calc(var(--u)*(.86 - ${((NOZZLE.y * MIST_H) / MIST_W).toFixed(4)}*var(--w)));width:calc(var(--u)*var(--w));transform-origin:${NOZZLE.x * 100}% ${NOZZLE.y * 100}%;rotate:14deg;mix-blend-mode:screen;pointer-events:none}
.pb-end{position:absolute;inset:auto 0 0;height:calc(var(--u)*3.4);background:linear-gradient(to bottom,transparent,var(--bk-surface) 96%)}
@media (min-width:600px){
.pb{--u:max(calc(100vw/41.02),min(calc(100vh/19.15),calc(100vw/19.2)));--side:calc(50vw - var(--u)*5.5);height:calc(var(--u)*21.58)}
.pb-wall{left:50%;right:auto;width:calc(var(--u)*41.02);margin-left:calc(var(--u)*-20.51)}
.pb-box{left:calc(50% - var(--u)*3.707);top:calc(var(--u)*2.1)}
.pb-card{left:auto;right:calc(50% + var(--u)*4.9);top:calc(var(--u)*2.25);width:min(calc(var(--u)*7.4),var(--side))}
.pb-words{right:auto;left:calc(50% + var(--u)*4.9);top:calc(var(--u)*2.6);width:min(calc(var(--u)*9.5),var(--side))}
.pb-name{font-size:min(calc(var(--u)*var(--s)*1.75),calc(var(--side)*var(--k)))}
.pb-mist{--w:17;rotate:-48deg}
}
.pb-photo{opacity:0;scale:1.05;filter:blur(18px);transition:opacity 420ms ease,filter 700ms ease,scale 900ms cubic-bezier(.2,.7,.2,1)}
.pb-photo[data-on]{opacity:1;scale:1;filter:none;transition-duration:520ms,1100ms,1300ms}
@keyframes pb-in{from{opacity:0;translate:0 .5rem;filter:blur(8px)}}
.pb-in>*{animation:pb-in 700ms cubic-bezier(.2,.7,.2,1) both}
.pb-in>:nth-child(2){animation-delay:70ms}.pb-in>:nth-child(3){animation-delay:140ms}.pb-in>:nth-child(4){animation-delay:210ms}
.pb-head{transition:translate 300ms cubic-bezier(.3,1.7,.5,1)}
.pb-head[data-down]{translate:0 11.5%;transition:translate 80ms ease-out}
@keyframes pb-tip{0%,8%{opacity:0;translate:0 -70%}24%{opacity:1;translate:0 -46%}36%,44%{opacity:1;translate:0 0;scale:.86}58%{opacity:.9;translate:0 -40%;scale:1}72%,to{opacity:0;translate:0 -60%}}
@keyframes pb-nod{0%,29%,56%,to{translate:0}36%,44%{translate:0 7%}50%{translate:0 -1%}}
.pb-tip{animation:pb-tip 3.4s ease-in-out infinite}
.pb-head[data-idle]{animation:pb-nod 3.4s ease-in-out infinite}
@keyframes pb-float{50%{translate:0 -7%}}
.pb-drop{animation:pb-float 5.6s ease-in-out infinite}
.pb-cell:nth-child(2) .pb-drop{animation-duration:6.7s;animation-delay:-2.1s}
.pb-cell:nth-child(3) .pb-drop{animation-duration:6.1s;animation-delay:-3.9s}
.pb-cell:nth-child(4) .pb-drop{animation-duration:7.2s;animation-delay:-1.2s}
.pb-cell:nth-child(5) .pb-drop{animation-duration:5.9s;animation-delay:-4.6s}
.pb-cell:nth-child(6) .pb-drop{animation-duration:6.5s;animation-delay:-.6s}
.pb-cell{transition:opacity 300ms ease,scale 500ms cubic-bezier(.3,1.5,.5,1)}
@media (prefers-reduced-motion:reduce){.pb-photo,.pb-photo[data-on]{transition:opacity 200ms ease;filter:none;scale:1}.pb-in>*,.pb-head[data-idle],.pb-drop{animation:none}.pb-tip{display:none}.pb-head,.pb-cell{transition:none}}
`;

/** The perfume's name as large as its column can hold, on one line, on two
 *  or on three: `--s` in units of the scene, `--k` so that its widest word
 *  stays whole in a narrow window. */
function nameFit(name: string) {
  const [one, two, three] = [1, 2, 3].map((lines) => 4 / blockWidth(name, lines));
  const s = one >= 0.95 ? Math.min(1.2, one) : two >= 0.66 ? Math.min(0.98, two) : Math.max(0.5, Math.min(0.66, three));
  return { "--s": s.toFixed(3), "--k": (0.97 / widestWord(name)).toFixed(3) } as React.CSSProperties;
}

/** The shop's name on its label: on one line while that is large enough to
 *  be a name on a bottle, else on two. In units of the scene. */
function labelFit(name: string) {
  const one = 4.75 / emWidth(name);
  return one >= 0.72 || !name.trim().includes(" ") ? Math.min(1.35, one) : Math.min(0.88, 4.75 / blockWidth(name, 2));
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function PerfumeBottleClient({
  shop,
  products,
  drops,
  hint,
  dropsHeading,
  addLabel,
  locale,
}: {
  shop: string;
  products: BottlePerfume[];
  drops: Drop[];
  hint: string;
  dropsHeading: string;
  addLabel: string;
  locale: LocaleCode;
}) {
  const rtl = readsRtl(locale);
  const [want, setWant] = useState<string | null>(null);
  // What the pump goes through, in order: every perfume, or the ones that
  // have the drop that was touched.
  const [queue, setQueue] = useState(products);
  const [shownId, setShownId] = useState(products[0]?.id ?? "");
  // Photos on the wall: the one shown, the ones before it, and the next one,
  // already loading behind them.
  const [hung, setHung] = useState(() => products.slice(0, 2).map((p) => p.id));
  const [down, setDown] = useState(false);
  const [touched, setTouched] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);

  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { load, spray: sprayMist } = useMist(canvasRef);
  const timers = useRef<number[]>([]);
  const add = useAddProducts();

  const shown = products.find((p) => p.id === shownId);
  const name = shorten(shown?.name ?? "", 3, 7.6);
  const place = queue.findIndex((p) => p.id === shownId);
  const wanted = drops.find((d) => d.id === want);

  const later = useCallback((run: () => void, ms: number) => {
    timers.current.push(window.setTimeout(run, ms));
  }, []);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  /** Down goes the pump, out comes the mist, and in it the next perfume. */
  const spray = useCallback(
    (to: BottlePerfume | undefined, from: BottlePerfume[]) => {
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
      const still = calm();
      setDown(true);
      later(() => setDown(false), 170);
      if (!still) void sprayMist();
      if (!to) return;
      setHung((h) => [...h.filter((id) => id !== to.id), to.id].slice(-4));
      later(() => {
        setShownId(to.id);
        // The one after it starts loading now.
        const after = from[(from.indexOf(to) + 1) % from.length];
        if (after && after.id !== to.id) setHung((h) => (h.includes(after.id) ? h : [after.id, ...h].slice(0, 5)));
      }, still ? 0 : COVERED_AT);
    },
    [later, sprayMist],
  );

  const press = () => {
    setTouched(true);
    window.navigator.vibrate?.(10);
    spray(queue[(place + 1) % Math.max(1, queue.length)], queue);
  };

  const showAll = () => {
    setWant(null);
    setQueue(products);
  };

  const pick = (id: string) => {
    setTouched(true);
    if (want === id) {
      showAll();
      return;
    }
    // The one on the wall is known already, so it comes last.
    const having = products.filter((p) => p.drops.includes(id));
    const next = [...having.filter((p) => p.id !== shownId), ...having.filter((p) => p.id === shownId)];
    setWant(id);
    setQueue(next);
    // On a phone the pump may be off the screen: go up to it first.
    const top = rootRef.current?.getBoundingClientRect().top ?? 0;
    const away = top < -40;
    if (away) rootRef.current?.scrollIntoView({ block: "start", behavior: calm() ? "auto" : "smooth" });
    window.setTimeout(() => spray(next[0], next), away && !calm() ? 520 : 0);
  };

  // One press by itself, so nobody has to be told what the pump does.
  const isTouched = useRef(false);
  useEffect(() => {
    isTouched.current ||= touched;
  }, [touched]);
  useEffect(() => {
    if (products.length < 2 || calm()) return;
    let wait = 0;
    let gone = false;
    void load().then(() => {
      if (gone) return;
      wait = window.setTimeout(() => {
        const top = rootRef.current?.getBoundingClientRect().top ?? -1;
        if (isTouched.current || document.visibilityState !== "visible" || top < -120) return;
        spray(products[1], products);
      }, 1500);
    });
    return () => {
      gone = true;
      window.clearTimeout(wait);
    };
  }, [load, products, spray]);

  const buy = () => {
    if (!shown) return;
    setTouched(true);
    add([shown]);
    setAddedId(shown.id);
    later(() => setAddedId(null), 1800);
  };

  return (
    <section ref={rootRef} data-perfume-bottle="" className="pb">
      <style href="bk-perfume-bottle" precedence="bk-sections">{CSS}</style>
      <div aria-hidden="true" className="pb-wall">
        <ScenePhoto src={`${PHOTOS}/home.webp`} wide={`${PHOTOS}/home-wide.webp`} wideFrom={600} priority className="!object-fill" />
      </div>
      <div aria-hidden="true" className="pb-end" />

      {shown && (
        <StoreLink href={shown.href} aria-label={shown.name} className="pb-card">
          <span className="relative block aspect-[4/5] overflow-hidden rounded-[1.15rem] bg-[#f6e6cb] shadow-[0_1.6rem_2.6rem_-1.1rem_rgb(58_26_2/.62),0_.2rem_.6rem_rgb(58_26_2/.22)] lg:rounded-[1.75rem]">
            {products.map((p, i) =>
              hung.includes(p.id) ? (
                <span key={p.id} data-on={p.id === shown.id || undefined} className="pb-photo absolute inset-0">
                  {p.image ? (
                    <FillPhoto src={p.image} sizes="(min-width:600px) 340px, 44vw" priority={i === 0} />
                  ) : (
                    <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center font-bk-display text-7xl font-black opacity-25">{p.name.charAt(0)}</span>
                  )}
                </span>
              ) : null,
            )}
          </span>
        </StoreLink>
      )}

      <div className="pb-box">
        <Image src={`${PHOTOS}/bottle.webp`} alt="" fill priority sizes="(min-width:600px) 420px, 82vw" className="object-fill" />

        <button
          type="button"
          onClick={press}
          onPointerEnter={() => void load()}
          aria-label={say(locale, "اضغط البخّاخ وشوف عطر ثاني", "Press the pump for another perfume")}
          className="absolute left-[25.7%] top-0 h-[26.2%] w-[48.9%] cursor-pointer touch-manipulation rounded-xl [-webkit-tap-highlight-color:transparent]"
        >
          <span aria-hidden="true" className="absolute inset-x-0 top-0 block h-[50.5%] overflow-hidden">
            <span data-down={down || undefined} data-idle={(!touched && !down && products.length > 1) || undefined} className="pb-head absolute left-[16.6%] top-[2.86%] block h-full w-[66.9%]">
              <Image src={`${PHOTOS}/pump.webp`} alt="" fill priority sizes="140px" className="object-fill" />
            </span>
          </span>
          {!touched && products.length > 1 && (
            <span aria-hidden="true" className="pointer-events-none absolute left-[27%] top-[-9%] aspect-square w-[46%]">
              <span className="pb-tip absolute inset-0 rounded-full border-2 border-[#fff3dc] bg-[#fff3dc]/45 shadow-[0_.3rem_.8rem_rgb(58_26_2/.35)]" />
            </span>
          )}
        </button>

        <div className={cn("absolute left-[14.19%] top-[34.26%] flex h-[16.47%] w-[72.43%] flex-col items-center justify-center px-[3%] text-center", rtl && "[direction:rtl]")}>
          <h1
            translate="no"
            className="text-balance font-bk-display font-black leading-none"
            style={{ fontSize: `calc(var(--u)*${labelFit(shop).toFixed(2)})` }}
          >
            {shop}
          </h1>
          <p className="mt-[2.5%] flex items-center justify-center gap-[.4em] font-bk-display font-bold leading-tight" style={{ fontSize: "calc(var(--u)*.35)" }}>
            {wanted && (
              <span>
                {say(locale, `بيها ${wanted.label}`, `With ${wanted.label.toLowerCase()}`)}
                <span aria-hidden="true" className="px-[.35em] opacity-50">·</span>
              </span>
            )}
            {touched && place >= 0 ? (
              <span className="tabular-nums">
                <bdi>{place + 1}</bdi> {say(locale, "من", "of")} <bdi>{queue.length}</bdi>
              </span>
            ) : (
              <span>{hint}</span>
            )}
            {wanted && (
              <button
                type="button"
                onClick={showAll}
                aria-label={say(locale, "رجّع كل العطور", "Back to every perfume")}
                className="relative flex h-[1.6em] w-[1.6em] items-center justify-center rounded-full bg-[#2b1505] text-[#fff3dc] before:absolute before:-inset-3 before:content-['']"
              >
                <MaterialIcon name="close" className="!text-[1.05em]" />
              </button>
            )}
          </p>
        </div>

        {drops.length > 0 && (
          <div className="absolute left-[11.6%] top-[53.2%] w-[77.6%]">
            {dropsHeading && <h2 className="text-balance text-center font-bk-display font-extrabold leading-none" style={{ fontSize: `calc(var(--u)*${Math.max(0.38, Math.min(0.5, 5.5 / emWidth(dropsHeading))).toFixed(3)})` }}>{dropsHeading}</h2>}
            <div className={cn("mt-[4.5%] flex flex-wrap justify-center gap-y-[calc(var(--u)*.22)]", rtl && "[direction:rtl]")}>
              {drops.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => pick(d.id)}
                  aria-pressed={want === d.id}
                  className={cn("pb-cell flex w-1/3 cursor-pointer touch-manipulation flex-col items-center [-webkit-tap-highlight-color:transparent]", want && (want === d.id ? "scale-110" : "opacity-50"))}
                >
                  <span className="pb-drop relative block aspect-square w-[82%]">
                    <Image src={d.image} alt="" fill sizes="110px" className="drop-shadow-[0_.35rem_.5rem_rgb(90_38_0/.4)]" />
                  </span>
                  <span className="mt-[calc(var(--u)*.06)] font-bk-display font-extrabold leading-none" style={{ fontSize: `calc(var(--u)*${Math.min(0.38, 1.4 / emWidth(d.label)).toFixed(3)})` }}>{d.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {shown && (
        <div aria-live="polite" className={cn("pb-words text-[#fff3dc]", rtl ? "text-right" : "text-left")}>
          <div key={shown.id} className="pb-in flex flex-col">
            <StoreLink href={shown.href} dir="auto" className="pb-name text-balance pb-[.1em] font-bk-display font-black leading-[1.02]" style={nameFit(name)}>
              {name}
            </StoreLink>
            <p className="mt-1 line-clamp-2 min-h-[1lh] text-pretty text-[.84rem] leading-snug lg:mt-2 lg:text-lg">{shown.line}</p>
            <LookPrice product={{ price: shown.price, compare_at_price: shown.compare }} locale={locale} className="mt-2 font-bk-display text-[1.45rem] font-black leading-none lg:mt-4 lg:text-[2.2rem]" />
            <div className={cn("mt-3 flex lg:mt-6", rtl && "flex-row-reverse")}>
              {shown.quick ? (
                <button type="button" onClick={buy} className={cn("flex h-11 items-center gap-1.5 rounded-full bg-[#fff3dc] px-5 font-bk-display text-[1.05rem] font-extrabold text-[#2b1505] lg:h-14 lg:px-8 lg:text-xl", rtl && "flex-row-reverse", PRESSABLE)}>
                  {addedId === shown.id ? (
                    <>
                      <MaterialIcon name="check" className="text-xl" />
                      {say(locale, "انضاف", "Added")}
                    </>
                  ) : (
                    addLabel
                  )}
                </button>
              ) : (
                <StoreLink href={shown.href} className={cn("flex h-11 items-center rounded-full bg-[#fff3dc] px-5 font-bk-display text-[1.05rem] font-extrabold text-[#2b1505] lg:h-14 lg:px-8 lg:text-xl", PRESSABLE)}>
                  {say(locale, "شوف العطر", "See it")}
                </StoreLink>
              )}
            </div>
          </div>
        </div>
      )}

      {/* The mist lies over everything, and black in it is nothing. */}
      <div aria-hidden="true" className="pb-box pointer-events-none">
        <canvas ref={canvasRef} width={MIST_W} height={MIST_H} className="pb-mist" />
      </div>
    </section>
  );
}
