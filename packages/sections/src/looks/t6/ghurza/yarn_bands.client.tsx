"use client";

import { useState, type CSSProperties } from "react";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { say } from "../../t3/shared";
import { YarnBall } from "./dyed";
import { PHOTOS, THREADS } from "./threads";

/** How many colours lie on the cloth at once. */
const SHOWN = 4;
/** Indexes into THREADS, newest first. */
const START = [0, 4, 3, 1];

// One photo of white knitting, each colour a band of four rows dyed over
// it. The photo is a tile of 8 stitches by 12 rows, every stitch 40 by 25,
// so a band ends along the stitches themselves (the zigzag) and the next
// one goes on in the same rows. The zigzag's picture starts with a solid
// strip under the band, or a hairline shows where the two meet. `--k`
// scales all of it.
const CSS = `
.yarn-cloth{--k:1}
@media (min-width:1024px){.yarn-cloth{--k:1.5}}
.yarn-band{position:relative;height:calc(112.5px*var(--k));margin-bottom:calc(-12.5px*var(--k));background-image:url(${PHOTOS}/knit.webp);background-size:calc(320px*var(--k)) calc(300px*var(--k));background-position:0 calc(var(--row)*100px*var(--k));background-blend-mode:multiply;
-webkit-mask:linear-gradient(#000 0 0) top/100% calc(100% - 13px*var(--k)) no-repeat,var(--edge) bottom left/calc(40px*var(--k)) calc(14.5px*var(--k)) repeat-x;mask:linear-gradient(#000 0 0) top/100% calc(100% - 13px*var(--k)) no-repeat,var(--edge) bottom left/calc(40px*var(--k)) calc(14.5px*var(--k)) repeat-x;
--edge:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 14.5' preserveAspectRatio='none'%3E%3Cpath d='M0 0H40V14.5L20 2 0 14.5z'/%3E%3C/svg%3E")}
.yarn-knit{animation:yarn-knit 560ms steps(4,end)}
.yarn-off{animation:yarn-off 560ms ease-in both}
@keyframes yarn-knit{from{transform:translateY(calc(-100px*var(--k)))}}
@keyframes yarn-off{to{opacity:0}}
@media (prefers-reduced-motion:reduce){.yarn-knit{animation:none}.yarn-off{display:none}}
`;

export function YarnBandsClient({
  heading,
  body,
  ask,
  locale,
}: {
  heading: string;
  body: string;
  /** The shop's WhatsApp with the message to send, `{colours}` in it. */
  ask: { digits: string; label: string; message: string } | null;
  locale: LocaleCode;
}) {
  // Every band ever knitted, newest first; the last one is on its way out.
  const [bands, setBands] = useState(START);
  const [knitted, setKnitted] = useState(0);
  const rtl = readsRtl(locale);
  const knit = (thread: number) => {
    setBands((now) => [thread, ...now].slice(0, SHOWN + 1));
    setKnitted((n) => n + 1);
  };
  const names = bands.slice(0, SHOWN).map((i) => resolveI18n(THREADS[i].name, locale));
  return (
    <section data-yarn-bands="" className="relative overflow-hidden bg-[#02c5ba] pb-14 pt-10 text-[#06303b] lg:pb-28 lg:pt-20">
      <style href="bk-yarn-bands" precedence="bk-sections">{CSS}</style>
      <div className="lg:grid lg:grid-cols-[minmax(0,1.15fr)_1fr] lg:items-center lg:gap-20">
        <div className={cn("px-5 lg:order-2 lg:pr-16", rtl ? "text-right" : "text-left")}>
          <h2 className="font-bk-display text-[2.9rem] font-extrabold leading-[1.2] text-balance lg:text-[5.5rem]">{heading}</h2>
          {body && <p className="mt-1 text-lg lg:mt-3 lg:text-2xl">{body}</p>}
          <div className="hidden lg:block">
            <Balls onPick={knit} locale={locale} className="mt-12" />
            <Ask ask={ask} names={names} rtl={rtl} className="mt-14" />
          </div>
        </div>

        <div className="yarn-cloth relative mt-7 lg:mt-0">
          {/* The needle holds the cloth; rows come out from under it. */}
          <div
            role="img"
            aria-label={say(locale, `قماش محبوك: ${names.join("، ")}`, `Knitted cloth: ${names.join(", ")}`)}
            className="[clip-path:inset(0_-3rem_-3rem_0)] lg:w-[calc(100%-1.5rem)]"
          >
            <div key={knitted} className={cn("[filter:drop-shadow(5px_7px_0_rgb(4_80_76/.6))]", knitted > 0 && "yarn-knit")}>
              {bands.map((thread, i) => (
                <div
                  key={knitted - i}
                  className={cn("yarn-band", i === SHOWN && "yarn-off !absolute inset-x-0 top-[calc(400px*var(--k))]")}
                  // A band keeps its own rows wherever it hangs.
                  style={{ backgroundColor: THREADS[thread].dye, "--row": (((knitted - i) % 3) + 3) % 3, zIndex: SHOWN + 1 - i } as CSSProperties}
                />
              ))}
            </div>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2.6rem] -translate-y-1/2 bg-[length:auto_100%] bg-right bg-no-repeat lg:-right-10 lg:h-16"
            style={{ backgroundImage: `url(${PHOTOS}/needle.webp)` }}
          />
        </div>

        <div className="px-5 pt-14 lg:hidden">
          <Balls onPick={knit} locale={locale} />
          <Ask ask={ask} names={names} rtl={rtl} className="mt-10" />
        </div>
      </div>
    </section>
  );
}

function Balls({ onPick, locale, className }: { onPick: (thread: number) => void; locale: LocaleCode; className?: string }) {
  return (
    <div className={cn("flex justify-between lg:justify-start lg:gap-9", readsRtl(locale) && "flex-row-reverse", className)}>
      {THREADS.map((t, i) => {
        const name = resolveI18n(t.name, locale);
        return (
          <button key={t.id} type="button" onClick={() => onPick(i)} aria-label={say(locale, `احبك بلون ${name}`, `Knit in ${name}`)} className={cn("relative rounded-full", PRESSABLE)}>
            <YarnBall dye={t.dye} className="w-[15vw] max-w-20 lg:w-20" />
          </button>
        );
      })}
    </div>
  );
}

function Ask({ ask, names, rtl, className }: { ask: { digits: string; label: string; message: string } | null; names: string[]; rtl: boolean; className?: string }) {
  if (!ask) return null;
  return (
    <a
      href={`https://wa.me/${ask.digits}?text=${encodeURIComponent(ask.message.replace("{colours}", names.join(rtl ? "، " : ", ")))}`}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("flex min-h-16 items-center justify-center gap-2.5 rounded-full bg-[#06303b] px-8 text-lg font-semibold text-[#fffdf7] lg:inline-flex", rtl && "flex-row-reverse", PRESSABLE, className)}
    >
      <WhatsAppIcon className="h-5 w-5" shadow={false} />
      {ask.label}
    </a>
  );
}
