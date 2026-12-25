"use client";

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { resolveI18n } from "@scheniders/shared";
import { WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { ScenePhoto, say } from "../../t3/shared";
import { Dyed } from "./dyed";
import { SewnWord } from "./sewn-word";
import { PHOTOS, THREADS } from "./threads";

/** Letters, numbers and spaces: what thread can write. */
const sewable = (typed: string) => typed.replace(/[^\p{L}\p{M}\p{N} ]/gu, "").replace(/\s+/g, " ").trimStart();

export function StitchNameClient({
  heading,
  firstWord,
  placeholder,
  ask,
  locale,
}: {
  heading: string;
  firstWord: string;
  /** Empty when the shopper only looks. */
  placeholder: string;
  /** The shop's WhatsApp with the message to send, `{name}` and `{colour}` in it. */
  ask: { digits: string; label: string; message: string } | null;
  locale: LocaleCode;
}) {
  const [typed, setTyped] = useState("");
  const [at, setAt] = useState(0);
  const thread = THREADS[at] ?? THREADS[0];
  const name = typed.trim();
  const rtl = readsRtl(locale);
  const colour = resolveI18n(thread.name, locale);
  const next = () => setAt((i) => (i + 1) % THREADS.length);
  const change = say(locale, `لون الخيط: ${colour}. غيّره`, `Yarn colour: ${colour}. Change it`);
  return (
    <section data-stitch-name="" className="relative overflow-hidden bg-[#02c5ba] text-[#06303b]">
      {/* The photo's top slides under the bar, so the hoop sits right below. */}
      <div className="relative -mt-[13%] aspect-[1080/1924] w-full lg:mt-0 lg:aspect-[2000/1123]">
        <div className="absolute inset-0 max-lg:[mask-image:linear-gradient(#000_93%,transparent)]">
          <ScenePhoto src={`${PHOTOS}/hero.webp`} wide={`${PHOTOS}/hero-wide.webp`} priority />
          <Dyed photo="thread" dye={thread.dye} className="absolute inset-x-0 bottom-0 h-[38.67%] lg:hidden" />
          <Dyed photo="thread-wide" dye={thread.dye} className="absolute bottom-0 right-0 hidden h-[51.91%] w-[65%] lg:block" />
        </div>
        <SewnWord
          word={name || firstWord}
          colour={thread.dye}
          className="absolute left-[10%] top-[37%] h-[27%] w-[80%] lg:left-[9.6%] lg:top-[27%] lg:h-[43%] lg:w-[38%]"
        />
        {/* The ball in the photo is a button too. */}
        <button type="button" onClick={next} aria-label={change} className="absolute left-0 top-[70%] h-[18.5%] w-[21%] rounded-r-full lg:left-[77%] lg:top-[78%] lg:h-[22%] lg:w-[19%] lg:rounded-t-full" />
      </div>

      <h1 className={cn("absolute inset-x-0 top-[4.6rem] px-6 text-center font-bk-display text-[1.6rem] font-extrabold leading-tight text-balance lg:left-[55%] lg:right-[5%] lg:top-[15%] lg:px-0 lg:text-[clamp(2.6rem,4.6vw,5.5rem)] lg:leading-[1.25]", rtl ? "lg:text-right" : "lg:text-left")}>
        {heading}
      </h1>

      {placeholder && (
        <div className={cn("relative -mt-[4.5rem] flex items-center gap-2 px-5 pb-8 lg:absolute lg:left-[55%] lg:right-[5%] lg:top-[38%] lg:mt-0 lg:max-w-[34rem] lg:gap-3 lg:p-0", rtl && "flex-row-reverse lg:ml-auto")}>
          <label className={cn("flex h-16 min-w-0 flex-1 items-center rounded-full bg-[#fffdf7] ps-6 pe-2 shadow-[4px_6px_0_rgb(4_80_76/.55)] focus-within:ring-[3px] focus-within:ring-[#06303b] lg:h-20 lg:ps-8 lg:pe-3", rtl && "[direction:rtl]")}>
            <span className="sr-only">{placeholder}</span>
            <input
              value={typed}
              onChange={(e) => setTyped(sewable(e.target.value))}
              maxLength={14}
              placeholder={placeholder}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              className="h-full min-w-0 flex-1 bg-transparent font-bk-display text-xl font-extrabold text-[#06303b] outline-none placeholder:font-semibold placeholder:text-[#06303b]/55 lg:text-2xl"
            />
            <button type="button" onClick={next} aria-label={change} className={cn("grid h-12 w-12 shrink-0 place-items-center lg:h-14 lg:w-14", PRESSABLE)}>
              <span className="relative block aspect-square w-10 drop-shadow-[2px_3px_2px_rgb(6_48_59/.4)] lg:w-12">
                <Dyed photo="yarn" dye={thread.dye} className="absolute inset-0" />
              </span>
            </button>
          </label>
          {name && ask && (
            <a
              href={`https://wa.me/${ask.digits}?text=${encodeURIComponent(ask.message.replace("{name}", name).replace("{colour}", colour))}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("inline-flex h-16 shrink-0 items-center gap-2 rounded-full bg-[#06303b] px-5 font-semibold text-[#fffdf7] lg:h-20 lg:px-8 lg:text-lg", rtl && "flex-row-reverse", PRESSABLE)}
            >
              <WhatsAppIcon className="h-5 w-5" shadow={false} />
              {ask.label}
            </a>
          )}
        </div>
      )}
    </section>
  );
}
