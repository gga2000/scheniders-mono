"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../../../helpers/format";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { Name } from "../name";
import { say } from "../say";
import { quiet } from "../motion";
import { MADA, titleLeading, titleType } from "../title";
import { BOX_CSS, ProductBox } from "./box";
import { Led, ledWidth } from "./led";

/** Everything is a part of the photo's width. `cx` is the middle of the slot,
 *  `lip` the line where a note goes in; a note lies in the shopper's hand at
 *  `hx`, `hy`, turned by `hr`, and grows by `k` on its way to the slot. */
const CSS = `${BOX_CSS}
.feed{--w:min(100vw,36rem);--cx:.5;--lip:.375;--nw:.44;--k:1.44;--mouth:.56;height:calc(var(--w)*1.80);background:linear-gradient(100deg,#0a6e4c,#05573b 45%,#0b6a49)}
.feed-m{left:calc(50% - var(--w)*.5);top:0;width:var(--w);height:calc(var(--w)*1.83917)}
.feed-in{left:0;right:0;top:calc(var(--w)*var(--lip));bottom:-1px;-webkit-mask-image:linear-gradient(transparent,#000 calc(var(--w)*.045));mask-image:linear-gradient(transparent,#000 calc(var(--w)*.045))}
.feed-n0{--hx:.262;--hy:.915;--hr:-7deg}.feed-n1{--hx:.5;--hy:.725;--hr:3deg}.feed-n2{--hx:.738;--hy:.925;--hr:6deg}
.feed[data-two] .feed-n0{--hy:.8}.feed[data-two] .feed-n1{--hx:.738;--hy:.83;--hr:6deg}
.feed-note{--dx:0px;--dy:0px;left:0;top:0;width:calc(var(--w)*var(--nw));aspect-ratio:1000/404;margin:calc(var(--w)*var(--nw)*-.202) 0 0 calc(var(--w)*var(--nw)*-.5);transform:translate(calc(var(--w)*var(--hx) + var(--dx)),calc(var(--w)*(var(--hy) - var(--lip)) + var(--dy))) rotate(var(--hr));transition:transform 420ms cubic-bezier(.2,1.5,.4,1),filter 200ms;filter:drop-shadow(0 .5rem .6rem rgb(0 30 20/.55))}
.feed-note[data-held]{transition:none;filter:drop-shadow(0 1.1rem 1rem rgb(0 30 20/.6))}
.feed-note[data-in]{animation:feed-in 880ms both;pointer-events:none}
.feed-note[data-back]{animation:feed-back 560ms cubic-bezier(.3,.9,.3,1) backwards}
.feed-note:not([data-in]):not([data-back]):not([data-held]):hover{filter:drop-shadow(0 .9rem .9rem rgb(0 30 20/.6)) brightness(1.04)}
.feed-tray{left:calc(var(--w)*.0567);top:calc(var(--w)*1.075);width:calc(var(--w)*.8866);height:calc(var(--w)*.578);border-radius:calc(var(--w)*.02)}
.feed-slot{left:calc(var(--w)*.129);top:calc(var(--w)*.309);width:calc(var(--w)*.742);height:calc(var(--w)*.246);border-radius:calc(var(--w)*.04);opacity:0;box-shadow:0 0 calc(var(--w)*.09) #7dffc0,inset 0 0 calc(var(--w)*.05) #7dffc0}
.feed-slot[data-lit]{animation:feed-lit 1000ms 420ms}
.feed-led{left:calc(var(--w)*.15);top:calc(var(--w)*.332);width:calc(var(--w)*.7);height:calc(var(--w)*.2);font-size:calc(var(--w)*.15);--line:.64}
.feed-title{left:4%;right:4%;top:calc(var(--w)*.035);height:calc(var(--w)*.25)}
.feed-box{--bd:calc(var(--w)*.088);perspective:calc(var(--w)*.9)}
.feed-drop{position:absolute;inset:0;display:block;transform-style:preserve-3d;animation:feed-drop 620ms calc(var(--i)*85ms) linear both;transform-origin:50% 100%}
.feed-words{animation:feed-words 320ms calc(var(--i)*85ms + 280ms) backwards}
.feed-box::before{animation:feed-words 240ms calc(var(--i)*85ms + 160ms) backwards}
@keyframes feed-in{42%{transform:translate(calc(var(--w)*var(--cx)),calc(var(--w)*(var(--mouth) - var(--lip) + var(--nw)*var(--k)*.202))) scale(var(--k));animation-timing-function:cubic-bezier(.5,0,.8,.6)}100%{transform:translate(calc(var(--w)*var(--cx)),calc(var(--w)*(var(--nw)*var(--k)*-.215))) scale(var(--k))}}
@keyframes feed-back{0%{transform:translate(calc(var(--w)*var(--cx)),calc(var(--w)*(var(--nw)*var(--k)*-.215))) scale(var(--k))}}
@keyframes feed-lit{25%,60%{opacity:1}40%{opacity:.35}}
@keyframes feed-drop{0%{transform:translateY(calc(var(--w)*-.62)) rotate(-7deg);animation-timing-function:cubic-bezier(.4,0,.9,.6)}45%{transform:translateY(0) rotate(3deg);animation-timing-function:cubic-bezier(.1,.4,.5,1)}62%{transform:translateY(-6%) rotate(-1deg);animation-timing-function:cubic-bezier(.5,0,.9,.6)}80%{transform:none}90%{transform:translateY(-1.2%)}100%{transform:none}}
@keyframes feed-words{from{opacity:0}}
@media (min-width:36.1rem) and (max-width:1023px){.feed-photo{-webkit-mask-image:linear-gradient(90deg,transparent,#000 5% 95%,transparent);mask-image:linear-gradient(90deg,transparent,#000 5% 95%,transparent)}}
@media (min-width:1024px){
.feed{--w:100vw;--cx:.809;--lip:.262;--nw:.155;--k:1.5;--mouth:.336;height:calc(var(--w)*.497)}
.feed[data-turned]{--cx:.191}
.feed-m{top:calc(var(--w)*-.024);height:calc(var(--w)*.5613)}
.feed[data-turned] .feed-photo{scale:-1 1}
.feed-n0{--hx:calc(var(--cx) - .083);--hy:.46;--hr:-6deg}.feed-n1{--hx:var(--cx);--hy:.387;--hr:2deg}.feed-n2{--hx:calc(var(--cx) + .083);--hy:.464;--hr:5deg}
.feed[data-two] .feed-n0{--hy:.415}.feed[data-two] .feed-n1{--hx:calc(var(--cx) + .083);--hy:.425;--hr:5deg}
.feed-box{--bd:calc(var(--w)*.032);perspective:calc(var(--w)*.5)}
.feed-tray{left:calc(var(--w)*.06);top:calc(var(--w)*.0785);width:calc(var(--w)*.504);height:calc(var(--w)*.41);border-radius:4px}
.feed[data-turned] .feed-tray{left:auto;right:calc(var(--w)*.06)}
.feed-slot{left:calc(var(--w)*(var(--cx) - .1385));top:calc(var(--w)*.2392);width:calc(var(--w)*.277);height:calc(var(--w)*.0945);border-radius:calc(var(--w)*.0145);box-shadow:0 0 calc(var(--w)*.035) #7dffc0,inset 0 0 calc(var(--w)*.02) #7dffc0}
.feed-led{left:calc(var(--w)*(var(--cx) - .13));top:calc(var(--w)*.2455);width:calc(var(--w)*.26);height:calc(var(--w)*.08);font-size:calc(var(--w)*.058);--line:.24}
.feed-title{left:calc(var(--w)*(var(--cx) - .175));right:auto;width:calc(var(--w)*.35);top:calc(var(--w)*.042);height:calc(var(--w)*.182)}
@keyframes feed-drop{0%{transform:translateY(calc(var(--w)*-.4)) rotate(-7deg);animation-timing-function:cubic-bezier(.4,0,.9,.6)}45%{transform:translateY(0) rotate(3deg);animation-timing-function:cubic-bezier(.1,.4,.5,1)}62%{transform:translateY(-6%) rotate(-1deg);animation-timing-function:cubic-bezier(.5,0,.9,.6)}80%{transform:none}90%{transform:translateY(-1.2%)}100%{transform:none}}
}
@media (prefers-reduced-motion:reduce){.feed-note[data-in]{animation:none;opacity:0}.feed-note[data-back],.feed-slot[data-lit],.feed-drop,.feed-words,.feed-box::before{animation:none}.feed-note{transition:none}}
`;

/** The bigger the sum, the deeper its paper. */
const PAPER = ["#f6fffb", "#c9f3dd", "#8fe3ba"] as const;

export function FeedNoteClient({ heading, screen, notes, locale }: { heading: string; screen: string; notes: { sum: number; products: SlimProduct[] }[]; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  /** The note inside the machine, the one before it on its way back, and the
   *  one whose products are in the tray. */
  const [fed, setFed] = useState<number | null>(null);
  const [back, setBack] = useState<number | null>(null);
  const [tray, setTray] = useState<number | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const grip = useRef<{ x: number; y: number; far: number; up: number } | null>(null);
  const touched = useRef(false);
  const dragged = useRef(false);

  const feed = (i: number) => {
    touched.current = true;
    setHeld(null);
    if (i === fed) return;
    setBack(fed);
    setFed(i);
    if (quiet()) setTray(i);
  };
  const amount = (sum: number) => formatPriceParts(sum, locale).amount;

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    touched.current = true;
    dragged.current = false;
    grip.current = { x: e.clientX, y: e.clientY, far: 0, up: 0 };
  };
  const move = (i: number) => (e: PointerEvent<HTMLButtonElement>) => {
    const g = grip.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    g.far = Math.max(g.far, Math.hypot(dx, dy));
    g.up = -dy;
    if (g.far < 6) return;
    dragged.current = true;
    if (held !== i) {
      setHeld(i);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    e.currentTarget.style.setProperty("--dx", `${dx}px`);
    e.currentTarget.style.setProperty("--dy", `${dy}px`);
  };
  /** Let go this far on its way up, and the slot takes it. A finger the page
   *  took over to scroll (it says no more where it is) counts by its way. */
  const up = (i: number, enough: number) => (e: PointerEvent<HTMLButtonElement>) => {
    const g = grip.current;
    grip.current = null;
    if (!g || g.far < 6) return;
    const note = e.currentTarget;
    const rest = () => {
      note.style.removeProperty("--dx");
      note.style.removeProperty("--dy");
    };
    if (g.up > enough) {
      feed(i);
      window.setTimeout(rest, 900);
    } else {
      setHeld(null);
      rest();
    }
  };

  // Once, when the scene comes up and nobody has touched it, the middle note
  // goes in by itself: the tray is never found empty.
  const show = useRef(feed);
  useEffect(() => {
    show.current = feed;
  });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let timer = 0;
    const seen = new IntersectionObserver(([e]) => {
      window.clearTimeout(timer);
      if (e.isIntersecting && !touched.current) timer = window.setTimeout(() => !touched.current && show.current(Math.min(1, notes.length - 1)), quiet() ? 0 : 700);
    }, { threshold: 0.55 });
    seen.observe(el);
    return () => {
      seen.disconnect();
      window.clearTimeout(timer);
    };
  }, [notes.length]);

  const got = tray === null ? null : notes[tray];

  return (
    <section data-feed-note="" className="overflow-hidden text-[#f6fffb]">
      <style href="bk-feed-note" precedence="bk-sections">{CSS}</style>
      <div ref={stage} data-two={notes.length === 2 ? "" : undefined} data-turned={rtl ? undefined : ""} className="feed relative overflow-hidden">
        <div className="feed-m absolute">
          <div aria-hidden="true" className="feed-photo absolute inset-0">
            <ScenePhoto src="/example-products/looks/t8_dugma/feed.webp" wide="/example-products/looks/t8_dugma/feed-wide.webp" />
          </div>
          <div className="feed-title absolute grid place-items-center text-center">
            <h2
              className="text-balance font-bk-display text-[length:var(--phone)] font-black leading-[var(--leading)] lg:text-[length:var(--wide)]"
              style={{ "--leading": titleLeading(heading, 1.12), "--phone": titleType(heading, { wide: "(var(--w)*.9)", high: "(var(--w)*.25)", leading: 1.12 }, MADA), "--wide": titleType(heading, { wide: "(var(--w)*.34)", high: "(var(--w)*.176)", leading: 1.12 }, MADA) } as CSSProperties}
            >
              {heading}
            </h2>
          </div>

          <span aria-hidden="true" data-lit={fed !== null ? "" : undefined} key={fed ?? "none"} className="feed-slot pointer-events-none absolute" />
          <div className="feed-led absolute grid place-items-center overflow-hidden">
            {tray === null ? <Led style={{ fontSize: `min(.72em,calc(var(--w)*var(--line)/${ledWidth(screen).toFixed(2)}))` }}>{screen}</Led> : <Led>{amount(notes[tray].sum)}</Led>}
          </div>

          <div aria-live="polite" className="feed-tray hide-scrollbar absolute overflow-x-auto overflow-y-hidden lg:overflow-hidden">
            {got && (
              <div key={tray} className={cn("flex h-full min-w-full items-start gap-[calc(var(--w)*.03)] px-[calc(var(--w)*.035)] pt-[calc(var(--w)*.075)] text-[#00452f] lg:flex-wrap lg:content-center lg:justify-center lg:gap-x-[calc(var(--w)*.018)] lg:gap-y-[calc(var(--w)*.016)] lg:px-[calc(var(--w)*.022)] lg:pt-0", rtl && "[direction:rtl]")}>
                {got.products.length > 0 ? (
                  got.products.map((p, i) => (
                    <StoreLink key={p.id} href={p.href} className={cn("flex w-[calc(var(--w)*.262)] shrink-0 flex-col first:ms-auto last:me-auto lg:!mx-0 lg:w-[calc(var(--w)*.1012)]", PRESSABLE)} style={{ "--i": i } as CSSProperties}>
                      <span className="feed-box dug-shade relative block aspect-[4/4.9] w-full lg:aspect-[4/4.3]">
                        <span className="feed-drop">
                          <ProductBox product={p} sizes="(min-width:1024px) 170px, 110px" />
                        </span>
                      </span>
                      <span className="feed-words mt-2 block text-start lg:mt-2.5">
                        <LookPrice product={{ price: p.price, compare_at_price: null }} locale={locale} className="font-bk-display text-[1.12rem] font-black leading-none lg:text-[1.4rem]" />
                        <Name locale={locale} className="mt-1 [--lines:2] text-[.78rem] font-semibold leading-snug lg:text-base lg:leading-snug">{p.name}</Name>
                      </span>
                    </StoreLink>
                  ))
                ) : (
                  <p className="feed-words m-auto max-w-[16rem] text-balance text-center text-lg font-bold lg:max-w-[24rem] lg:text-3xl" style={{ "--i": 0 } as CSSProperties}>{say(locale, "بهالمبلغ ماكو شي هسه. جرّب ورقة أكبر.", "Nothing at that price right now. Try a bigger note.", "بەم پارەیە ئێستا هیچ نییە. پارەیەکی گەورەتر تاقی بکەرەوە.")}</p>
                )}
              </div>
            )}
          </div>

          <div className="feed-in pointer-events-none absolute">
            {notes.map((n, i) => (
              <button
                key={n.sum}
                type="button"
                aria-pressed={fed === i}
                aria-label={`${amount(n.sum)} ${formatPriceParts(n.sum, locale).currency}`}
                data-held={held === i ? "" : undefined}
                data-in={fed === i ? "" : undefined}
                data-back={back === i && fed !== i ? "" : undefined}
                onPointerDown={down}
                onPointerMove={move(i)}
                onPointerUp={up(i, 36)}
                onPointerCancel={up(i, 0)}
                onClick={() => {
                  // The press that ends a drag has said its word already.
                  if (!dragged.current) feed(i);
                  dragged.current = false;
                }}
                onAnimationEnd={(e) => {
                  if (e.animationName === "feed-in") setTray(i);
                  if (e.animationName === "feed-back") setBack(null);
                }}
                className={`feed-note feed-n${i} pointer-events-auto absolute cursor-grab touch-pan-y select-none active:cursor-grabbing`}
                style={{ zIndex: fed === i || held === i ? 3 : i === 1 ? 2 : 1 }}
              >
                <FillPhoto src="/example-products/looks/t8_dugma/note.webp" sizes="(min-width:1024px) 360px, 260px" className="pointer-events-none object-fill" />
                <span aria-hidden="true" className="absolute inset-0 mix-blend-multiply" style={{ background: PAPER[Math.min(i, PAPER.length - 1)] }} />
                <span className="absolute inset-0 grid place-items-center font-bk-display text-[length:calc(var(--w)*var(--nw)*.21)] font-black tabular-nums leading-none text-[#00513a]">{amount(n.sum)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
