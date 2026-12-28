"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../../../helpers/format";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { Name } from "../name";
import { say } from "../say";
import { useAddProducts } from "../../t3/use-add";
import { quiet } from "../motion";
import { MADA, titleLeading, titleType } from "../title";
import { BOX_CSS, ProductBox, STANDING } from "./box";
import { Led, ledWidth } from "./led";
import { CODES, onPhone, PLACES, refill, stock } from "./machine";

/** The photo's width is the measure of everything: all that moves stands on
 *  the photographed machine at a part of it (./machine). On a phone the
 *  machine fills the screen, as long as its tray stays above the fold. */
const CSS = `${BOX_CSS}
.vend{--w:max(29rem,min(100vw/.545,(100svh - var(--above,2.25rem) - 3.9rem)/.901));--half:.06;--bw:.128;--word:.046;--sum:.074;--room:.21;--line:.25;--winx:.276;--winy:.2905;--winw:.449;--winh:.4165;--trayx:.282;--trayy:.885;--trayw:.438;--trayh:.179;--lie:.157;--fall:.52;height:max(calc(100svh - var(--above,2.25rem)),calc(var(--w)*.937 + 8.6rem));background:linear-gradient(#01281d,#07573f 45%,#0a1511 80%)}
.vend-m{left:calc(50% - var(--w)*.5);top:calc(3.8rem - var(--w)*.163);width:var(--w);height:calc(var(--w)*1.32105)}
.vend-photo{-webkit-mask-image:linear-gradient(90deg,transparent,#000 9% 91%,transparent);mask-image:linear-gradient(90deg,transparent,#000 9% 91%,transparent)}
.vend-at{position:absolute;left:calc(var(--w)*var(--l));top:calc(var(--w)*var(--t));width:calc(var(--w)*var(--wd));height:calc(var(--w)*var(--ht))}
.vend-win{perspective:calc(var(--w)*.8)}
.vend-slot{position:absolute;transform-style:preserve-3d;left:calc(var(--w)*(var(--x) - var(--winx) - var(--bw)*.5));top:calc(var(--w)*(var(--y) - var(--winy)) - var(--w)*var(--bw)*1.25);width:calc(var(--w)*var(--bw));height:calc(var(--w)*var(--bw)*1.25)}
.vend-lies{--bw:calc(var(--half)*2);perspective:calc(var(--w)*.8)}
.vend-slot,.vend-lies{--bd:calc(var(--w)*var(--bw)*.35)}
.vend-up{animation:vend-up 420ms cubic-bezier(.2,.9,.25,1) backwards}
.vend-up>*{animation:vend-in 240ms backwards}
.vend-fall{z-index:3;animation:vend-fall 1020ms linear both;transform-origin:50% 100%}
.vend-land{transform-origin:50% 100%;animation:vend-land 620ms linear both}
.vend-words{animation:vend-words 380ms 260ms cubic-bezier(.2,.9,.25,1) backwards}
.vend-m[data-thud]{animation:vend-thud 260ms 210ms linear}
.vend-key{left:calc(var(--w)*var(--kx));top:calc(var(--w)*var(--ky));width:calc(var(--w)*.066);height:calc(var(--w)*.057);font-size:calc(var(--w)*.0185)}
.vend-lit{left:50%;top:50%;width:calc(var(--w)*.104);height:calc(var(--w)*.104);margin:calc(var(--w)*-.052) 0 0 calc(var(--w)*-.052);opacity:0;transition:opacity 220ms}
.vend-key[data-lit] .vend-lit{opacity:1;transition-duration:40ms}
.vend-key:not([data-lit]) .vend-lit{animation:vend-call 5.6s calc(var(--i)*420ms + 1s) infinite}
.vend-key:not([data-lit]) .vend-code{animation:vend-code 5.6s calc(var(--i)*420ms + 1s) infinite}
.vend-led-a{animation:vend-a 7s infinite}.vend-led-b{animation:vend-b 7s infinite}
.vend-hand{animation:vend-hand 1.1s ease-in-out infinite alternate}
@keyframes vend-up{from{transform:translate3d(calc(var(--bd)*-.1),0,calc(var(--w)*-.26)) rotateY(-19deg) rotateX(0deg)}}
@keyframes vend-in{from{opacity:0}}
@keyframes vend-fall{0%{transform:${STANDING}}6%{transform:translate3d(calc(var(--w)*-.0028),0,calc(var(--w)*-.012)) rotateY(-18.5deg) rotateX(0deg)}12%{transform:translate3d(calc(var(--w)*-.0048),0,calc(var(--w)*-.004)) rotateY(-18deg) rotateX(0deg)}18%{transform:translate3d(calc(var(--w)*-.0024),0,calc(var(--w)*.006)) rotateY(-17.5deg) rotateX(0deg)}24%{transform:translate3d(calc(var(--w)*-.004),0,calc(var(--w)*.015)) rotateY(-17deg) rotateX(0deg)}31%{transform:translate3d(calc(var(--w)*-.002),0,calc(var(--w)*.026)) rotateY(-15deg) rotateX(0deg)}38%{transform:translate3d(calc(var(--w)*0),0,calc(var(--w)*.038)) rotateY(-13deg) rotateX(-4deg);animation-timing-function:cubic-bezier(.5,0,.95,.6)}54%{transform:translate3d(calc(var(--w)*0),calc(var(--w)*.012),calc(var(--w)*.05)) rotateY(-9deg) rotateX(-34deg);animation-timing-function:cubic-bezier(.4,.1,.9,.7)}100%{transform:translate3d(calc(var(--w)*0),calc(var(--w)*var(--fall)),calc(var(--w)*.05)) rotateY(0deg) rotateX(-96deg)}}
@keyframes vend-land{0%{transform:translateY(-150%) rotate(-14deg);animation-timing-function:cubic-bezier(.4,0,.9,.6)}40%{transform:translateY(0) rotate(5deg);animation-timing-function:cubic-bezier(.1,.4,.5,1)}58%{transform:translateY(-11%) rotate(-2deg);animation-timing-function:cubic-bezier(.5,0,.9,.6)}76%{transform:translateY(0) rotate(1.5deg)}88%{transform:translateY(-2%) rotate(-.6deg)}100%{transform:none}}
@keyframes vend-words{from{opacity:0;translate:0 .5rem}}
@keyframes vend-thud{20%{transform:translateY(3px)}45%{transform:translateY(-2px)}70%{transform:translateY(1px)}}
@keyframes vend-call{0%,16%,100%{opacity:0}5%,9%{opacity:.9}}
@keyframes vend-code{0%,14%,100%{color:#fff}5%,9%{color:#00513a}}
@keyframes vend-a{0%,52%{opacity:1}56%,96%{opacity:0}100%{opacity:1}}
@keyframes vend-b{0%,52%{opacity:0}56%,96%{opacity:1}100%{opacity:0}}
@keyframes vend-hand{to{translate:18% 0}}
${PLACES}
@media (min-width:1024px){
.vend{--high:max(36rem,min(100svh - var(--above,2.25rem),64vw));--w:max(100vw,calc(var(--high)/.4743));--half:.0245;--bw:.074;--word:.031;--sum:.054;--room:.158;--line:.192;--winx:.1783;--winy:.0771;--winw:.4286;--winh:.2526;--trayx:.1817;--trayy:.3611;--trayw:.4229;--trayh:.0668;--lie:.0615;--fall:.32;height:var(--high);background:#02402f}
.vend-m{left:calc(50% - var(--w)*.4992);top:0;height:calc(var(--w)*.47429)}
.vend-photo{-webkit-mask-image:none;mask-image:none}
.vend-win{perspective:calc(var(--w)*.62)}
.vend-key{width:calc(var(--w)*.0345);height:calc(var(--w)*.036);font-size:calc(var(--w)*.0112)}
.vend-lit{width:calc(var(--w)*.0745);height:calc(var(--w)*.0745);margin:calc(var(--w)*-.03725) 0 0 calc(var(--w)*-.03725)}
}
@media (prefers-reduced-motion:reduce){.vend-up,.vend-up>*,.vend-fall,.vend-land,.vend-words,.vend-m[data-thud],.vend-lit,.vend-code,.vend-led-a,.vend-led-b,.vend-hand{animation:none!important}.vend-led-b{opacity:0}}
`;

const at = (l: string, t: string, wd: string, ht: string) => ({ "--l": l, "--t": t, "--wd": wd, "--ht": ht }) as CSSProperties;
/** The sign and the small screen, on a phone and on a computer. */
const SIGN = "[--l:.268] [--t:.192] [--wd:.465] [--ht:.081] lg:[--l:.6406] lg:[--t:.0777] lg:[--wd:.184] lg:[--ht:.0794]";
const SCREEN = "[--l:.282] [--t:.743] [--wd:.236] [--ht:.089] lg:[--l:.642] lg:[--t:.176] lg:[--wd:.181] lg:[--ht:.071]";

const BOX_PHOTO = "(min-width:1024px) 160px, 100px";

interface Drop {
  id: number;
  slot: number;
  product: number;
}

export function PressDropClient({ heading, screen, products, button, locale }: { heading: string; screen: string; products: SlimProduct[]; button: { label: string; href: string } | null; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  const count = products.length;
  const [slots, setSlots] = useState(() => (count > 0 ? stock(count) : []));
  /** How many times each compartment was filled again. */
  const [turns, setTurns] = useState(() => CODES.map(() => 0));
  const [falling, setFalling] = useState<Drop[]>([]);
  const [lies, setLies] = useState<Drop | null>(null);
  const [thud, setThud] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const drops = useRef(0);
  const next = useRef<number | null>(null);

  const press = (slot: number) => {
    if (count === 0 || falling.some((d) => d.slot === slot)) return;
    drops.current += 1;
    const drop = { id: drops.current, slot, product: slots[slot] };
    if (quiet()) land(drop);
    else setFalling((now) => [...now, drop]);
  };
  const land = (drop: Drop) => {
    const wide = window.matchMedia("(min-width:1024px)").matches;
    const shown = CODES.flatMap((_, s) => (wide || onPhone(s) ? [s] : []));
    const after = refill(slots, drop.slot, shown, next.current ?? shown.length, count);
    next.current = after.next;
    setSlots(after.slots);
    setTurns((now) => now.map((t, s) => (s === drop.slot ? t + 1 : t)));
    setFalling((now) => now.filter((d) => d.id !== drop.id));
    setLies(drop);
    setThud(!quiet());
  };

  // Left alone, it lets the first one go by itself, once: a machine that has
  // done it is easier to believe than one that says it can.
  const show = useRef(press);
  useEffect(() => {
    show.current = press;
  });
  useEffect(() => {
    const el = stage.current;
    if (!el || count === 0 || quiet()) return;
    let timer = 0;
    const seen = new IntersectionObserver(([e]) => {
      window.clearTimeout(timer);
      if (e.isIntersecting && drops.current === 0) timer = window.setTimeout(() => drops.current === 0 && show.current(0), 1500);
    }, { threshold: 0.5 });
    seen.observe(el);
    return () => {
      seen.disconnect();
      window.clearTimeout(timer);
    };
  }, [count]);

  const price = (p: SlimProduct) => formatPriceParts(p.price, locale).amount;
  const last = falling.at(-1) ?? lies;
  const got = lies ? products[lies.product] : null;
  const amount = got ? price(got) : "";

  return (
    <section data-press-drop="" className="text-[#f6fffb]">
      <style href="bk-press-drop" precedence="bk-sections">{CSS}</style>
      <div ref={stage} className="vend relative overflow-hidden">
        <div className="vend-m absolute" data-thud={thud ? "" : undefined} onAnimationEnd={(e) => e.animationName === "vend-thud" && setThud(false)}>
          <div aria-hidden="true" className="vend-photo absolute inset-0">
            <ScenePhoto src="/example-products/looks/t8_dugma/machine.webp" wide="/example-products/looks/t8_dugma/machine-wide.webp" priority />
          </div>

          <div className={cn("vend-at grid place-items-center text-center", SIGN)}>
            <h1
              className="-translate-y-[.05em] text-balance font-bk-display text-[length:var(--phone)] font-black leading-[var(--leading)] text-[#00513a] lg:text-[length:var(--wide)]"
              style={{ "--leading": titleLeading(heading, 1.16), "--phone": titleType(heading, { wide: "(var(--w)*.4)", high: "(var(--w)*.074)", leading: 1.16 }, MADA), "--wide": titleType(heading, { wide: "(var(--w)*.16)", high: "(var(--w)*.074)", leading: 1.16 }, MADA) } as CSSProperties}
            >
              {heading}
            </h1>
          </div>

          <div className="vend-at vend-win overflow-hidden" style={at("var(--winx)", "var(--winy)", "var(--winw)", "var(--winh)")}>
            {slots.map((product, slot) => {
              const gone = falling.some((d) => d.slot === slot);
              const p = products[product];
              return (
                <button key={slot} type="button" onClick={() => press(slot)} aria-label={`${CODES[slot]}: ${p.name}, ${price(p)}`} className={cn(`vend-slot dug-shade at-${slot} cursor-pointer`, !onPhone(slot) && "hidden lg:block")}>
                  {!gone && <ProductBox key={turns[slot]} product={p} sizes={BOX_PHOTO} className={turns[slot] > 0 ? "vend-up" : undefined} />}
                  <span className="absolute left-1/2 top-full flex h-[1.35rem] items-stretch [transform:translate3d(-50%,-62%,2px)] overflow-hidden whitespace-nowrap rounded-[.3rem] bg-[#f6fffb] text-[.75rem] font-extrabold leading-none text-[#00513a] shadow-[0_2px_6px_rgb(0_40_28/.35)] [direction:ltr] lg:h-8 lg:rounded-[.45rem] lg:text-lg">
                    <span className="flex items-center bg-[#00684a] px-1.5 text-[#f6fffb] lg:px-2">{CODES[slot]}</span>
                    <span className="flex items-center px-1.5 tabular-nums lg:px-2">{price(p)}</span>
                  </span>
                </button>
              );
            })}
            {falling.map((d) => (
              <div key={d.id} aria-hidden="true" className={cn(`vend-slot at-${d.slot} pointer-events-none`, !onPhone(d.slot) && "hidden lg:block")} style={{ zIndex: 3 }}>
                <ProductBox product={products[d.product]} sizes={BOX_PHOTO} className="vend-fall" onEnd={() => land(d)} />
              </div>
            ))}
          </div>

          <div aria-hidden="true" className={cn("vend-at grid place-items-center overflow-hidden", SCREEN)}>
            {last && !falling.length ? (
              <>
                <Led className="vend-led-a col-start-1 row-start-1" style={{ fontSize: `min(calc(var(--w)*var(--sum)),calc(var(--w)*var(--room)/${(amount.length * 0.46).toFixed(2)}))` }}>{amount}</Led>
                <Invite text={screen} className="vend-led-b col-start-1 row-start-1" />
              </>
            ) : last ? (
              <Led style={{ fontSize: "calc(var(--w)*var(--sum)*1.1)" }}>{CODES[last.slot]}</Led>
            ) : (
              <Invite text={screen} />
            )}
          </div>

          {CODES.map((code, slot) => (
            <button
              key={code}
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              data-lit={falling.some((d) => d.slot === slot) ? "" : undefined}
              onClick={() => press(slot)}
              className={cn(`vend-key at-${slot} absolute -translate-x-1/2 -translate-y-1/2 select-none font-bold`, !onPhone(slot) && "hidden lg:block")}
              style={{ "--i": onPhone(slot) ? (slot % 4) + (slot < 4 ? 0 : 2) : slot } as CSSProperties}
            >
              <span className="vend-lit pointer-events-none absolute">
                <FillPhoto src="/example-products/looks/t8_dugma/key-lit.webp" sizes="140px" />
              </span>
              <span className="vend-code absolute inset-0 grid place-items-center text-[#f6fffb] transition-colors duration-100 [text-shadow:0_1px_2px_rgb(0_40_28/.6)] [[data-lit]>&]:text-[#00513a] [[data-lit]>&]:[text-shadow:none]">{code}</span>
            </button>
          ))}

          <div className="vend-at overflow-hidden" style={at("var(--trayx)", "var(--trayy)", "var(--trayw)", "var(--trayh)")}>
            {lies && got && (
              <div key={lies.id} aria-live="polite" className={`at-${lies.slot}`}>
                <StoreLink href={got.href} tabIndex={-1} aria-hidden="true" className="vend-lies dug-shade absolute left-[calc(var(--w)*(var(--tx)-var(--trayx)-var(--half)))] top-[calc(var(--w)*var(--lie)-var(--w)*var(--half)*2.5)] h-[calc(var(--w)*var(--half)*2.5)] w-[calc(var(--w)*var(--half)*2)]">
                  <span className="vend-land absolute inset-0 [transform-style:preserve-3d]">
                    <ProductBox product={got} sizes={BOX_PHOTO} />
                  </span>
                </StoreLink>
              </div>
            )}
          </div>
          {lies && got && <Words key={lies.id} slot={lies.slot} product={got} locale={locale} />}
        </div>

        {button && (
          <div className="absolute inset-x-4 bottom-4 flex justify-center lg:inset-x-auto lg:bottom-[calc(var(--high)-var(--w)*.418)] lg:left-[calc(50%+var(--w)*.1414)] lg:w-[calc(var(--w)*.184)]">
            <StoreLink href={button.href} className={cn("flex min-h-14 items-center justify-center gap-2 rounded-[.9rem] bg-bk-primary px-7 text-lg font-bold text-bk-on-primary lg:min-h-16 lg:w-full lg:px-4 lg:text-xl", rtl && "flex-row-reverse", PRESSABLE)}>
              {button.label}
              <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
            </StoreLink>
          </div>
        )}
      </div>
    </section>
  );
}

/** The line on the screen, as large as it has room for, and an arrow to the
 *  buttons beside it. */
function Invite({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cn("flex items-center gap-[.3em]", className)} style={{ fontSize: `min(calc(var(--w)*var(--word)),calc(var(--w)*var(--line)/${(ledWidth(text) + 1.4).toFixed(2)}))` }}>
      {text && <Led>{text}</Led>}
      <MaterialIcon name="arrow_forward" className="vend-hand text-[1.1em] text-[#a8ffd3] [text-shadow:0_0_.35em_rgb(60_255_160/.75)] lg:rotate-90" />
    </span>
  );
}

/** How wide a price stands, in its own letters: the digits, then the small currency. */
const priceWide = (price: number, locale: LocaleCode) => formatPriceParts(price, locale).amount.length * 0.55 + 1.2;

/** Beside the box in the tray: what it is, what it costs, and the way to have
 *  it. In the machine of a small phone the price gives way to the button. */
function Words({ product: p, slot, locale }: { product: SlimProduct; slot: number; locale: LocaleCode }) {
  const add = useAddProducts();
  const [added, setAdded] = useState(false);
  const rtl = readsRtl(locale);
  const round = cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#00684a] text-[#f6fffb] shadow-[inset_0_2px_3px_rgb(255_255_255/.35),0_4px_10px_rgb(0_60_40/.35)] lg:h-14 lg:w-14", PRESSABLE);
  return (
    <div className={cn(`vend-words at-${slot} absolute left-[var(--from)] right-[var(--to)] top-[calc(var(--w)*(var(--trayy)+.012))] ml-[var(--push)] lg:w-fit lg:max-w-[calc(var(--w)*.25)] flex h-[calc(var(--w)*(var(--trayh)-.024))] items-center gap-2 text-[#00452f] lg:gap-5`, rtl && "[direction:rtl]")}>
      <StoreLink href={p.href} className="min-w-0 flex-1 text-start max-lg:[container-type:inline-size]" style={{ "--fits": `calc(100cqw / ${priceWide(p.price, locale).toFixed(2)})` } as CSSProperties}>
        <Name locale={locale} className="[--lines:2] text-[.9rem] font-bold leading-snug lg:[--lines:1] lg:text-xl lg:leading-snug">{p.name}</Name>
        <LookPrice product={{ price: p.price, compare_at_price: p.compare }} locale={locale} className="font-bk-display text-[length:min(1.55rem,var(--fits))] font-black leading-tight lg:text-[2.1rem]" />
      </StoreLink>
      {p.quick ? (
        <button
          type="button"
          aria-label={added ? say(locale, "صار بالسلة", "In the bag", "لە سەبەتەدایە") : say(locale, `ضيف ${p.name}`, `Add ${p.name}`, `${p.name} زیاد بکە`)}
          className={round}
          onClick={() => {
            add([p]);
            setAdded(true);
          }}
        >
          <MaterialIcon name={added ? "check" : "add"} className="text-2xl lg:text-3xl" />
        </button>
      ) : (
        <StoreLink href={p.href} aria-label={p.name} className={round}>
          <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl lg:text-3xl" />
        </StoreLink>
      )}
    </div>
  );
}
