"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { ScenePhoto } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { tell } from "../tell";
import { BEAR_SHAPE, BLINK, BLINKS, BODY, BOW, FEET, HEAD, LAUGH, NECK, PHOTOS, SHADE, type Outfit } from "./bear";
import { Piece } from "./piece";
import { PEAK, tickling, type Tickling } from "./tickling";

// `--bear` is how tall he stands. His shadow falls on the wall to his right,
// where the sun in the photo throws it, and moves away from him as he jumps.
const CSS = `
.bear-room{--tall:clamp(33rem,calc(100svh - var(--above,2.25rem)),58rem);--bear:min(calc(var(--tall)*.62),calc(94vw*1870/1360));height:var(--tall)}
.bear{height:var(--bear);aspect-ratio:${BEAR_SHAPE};transform-origin:${FEET};will-change:transform}
.bear-spot{left:50%;bottom:calc(var(--tall)*.115);transform:translateX(-49.4%)}
.bear-word{inset:4.6rem 5vw auto;height:calc(var(--tall) - 4.6rem - var(--bear)*.985 - var(--tall)*.115);--wide:90vw;--high:max(5rem,calc(var(--tall) - 4.6rem - var(--bear)*.93 - var(--tall)*.115))}
.bear-top{transform-origin:${NECK};will-change:transform}
@keyframes bear-breathe{to{transform:scale(1.006,1.012)}}
.bear-alive{transform-origin:${FEET};animation:bear-breathe 2.1s ease-in-out infinite alternate}
${BLINKS}
@keyframes bear-tag{0%{transform:scale(.7)}55%{transform:scale(1.08)}100%{transform:none}}
.bear-tag{animation:bear-tag .4s ease-out}
@media (min-width:1024px){
.bear-room{--tall:clamp(34rem,calc(100svh - var(--above,2.25rem)),66rem);--bear:min(calc(var(--tall)*.8),calc(44vw*1870/1360))}
.bear-spot{left:31%;bottom:calc(var(--tall)*.07)}
.bear-word{inset:0 5vw auto 48vw;height:calc(var(--tall)*.8);--wide:46vw;--high:calc(var(--tall)*.5)}
}
@media (prefers-reduced-motion:reduce){.bear-alive,.bear-tag{animation:none}}
`;

export interface Clothes {
  outfit: Outfit;
  label: string;
  href: string;
}

export function BearOutfitsClient({ word, clothes, locale }: { word: string; clothes: Clothes[]; locale: LocaleCode }) {
  const [on, setOn] = useState(0);
  /** How many of his clothes are here: always the next ones too. */
  const [packed, setPacked] = useState(1);
  const [landed, setLanded] = useState(0);
  const section = useRef<HTMLElement>(null);
  const bear = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLSpanElement>(null);
  const laughs = useRef<HTMLSpanElement>(null);
  const him = useRef<Tickling | null>(null);
  const finger = useRef<{ x: number; y: number; far: number } | null>(null);
  /** Touched by the shopper: he does nothing by himself any more. */
  const known = useRef(false);
  const rtl = readsRtl(locale);
  const arabic = /\p{Script=Arabic}/u.test(word);
  const count = clothes.length;
  const now = clothes[on];

  useEffect(() => {
    const [box, body, head, laughing, wall, floor, said, ha] = [section.current, bear.current, top.current, face.current, shade.current, foot.current, title.current, laughs.current];
    const spot = body?.parentElement;
    if (!box || !body || !spot || !head || !laughing || !wall || !floor || !said || !ha) return;
    let calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const low = parseFloat(getComputedStyle(spot).bottom);
    const sound = /\p{Script=Arabic}/u.test(said.textContent ?? "") ? "ه" : "ha";
    const moves = tickling({
      draw({ up: high, ...p }) {
        const tall = body.offsetHeight;
        // Under a low ceiling he leaps lower: his ears may just leave the wall.
        const up = high * Math.min(1, (box.offsetHeight - spot.offsetHeight - low + tall * 0.05) / (tall * PEAK));
        body.style.transform = `translate3d(0,${(-up * tall).toFixed(1)}px,0) rotate(${p.lean.toFixed(2)}deg) scale(${p.wide.toFixed(4)},${p.tall.toFixed(4)})`;
        head.style.transform = `translate3d(0,${(p.sink * tall).toFixed(1)}px,0) rotate(${p.nod.toFixed(2)}deg)`;
        laughing.style.opacity = p.laugh > 0.1 ? "1" : "0";
        wall.style.transform = `translate3d(${((0.13 + up * 0.42) * tall).toFixed(1)}px,${((0.015 - up * 0.72) * tall).toFixed(1)}px,0) rotate(${p.lean.toFixed(2)}deg) scale(${p.wide.toFixed(4)},${p.tall.toFixed(4)})`;
        floor.style.transform = `scale(${(p.wide * (1 - up * 1.3)).toFixed(3)})`;
        floor.style.opacity = (1 - up * 2).toFixed(3);
        ha.style.transform = `translate3d(0,${(p.sink * tall * 1.6).toFixed(1)}px,0) rotate(${(p.nod * 0.18).toFixed(2)}deg)`;
      },
      onLaugh(length) {
        ha.textContent = sound.repeat(length);
        said.style.visibility = length ? "hidden" : "visible";
      },
      onChange() {
        setOn((i) => (i + 1) % count);
      },
      onLand() {
        setLanded((n) => n + 1);
      },
    });
    him.current = moves;
    // His next clothes come once he stands there in these.
    const packing = setTimeout(() => setPacked(2), 900);
    const timers: ReturnType<typeof setTimeout>[] = [];
    let hinted = false;
    const seen = new IntersectionObserver(([it]) => {
      moves.watch(it.isIntersecting);
      if (!it.isIntersecting || hinted) return;
      hinted = true;
      calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      for (const wait of calm || count < 2 ? [] : [2000, 7200]) timers.push(setTimeout(() => !known.current && window.scrollY < box.offsetHeight * 0.5 && moves.itch(), wait));
    });
    seen.observe(box);
    return () => {
      clearTimeout(packing);
      timers.forEach(clearTimeout);
      seen.disconnect();
      moves.free();
      him.current = null;
    };
  }, [count]);

  useEffect(() => {
    if (landed) setPacked((n) => Math.min(count, Math.max(n, on + 2)));
  }, [landed, on, count]);

  const tickle = () => {
    known.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOn((i) => (i + 1) % count);
      setLanded((n) => n + 1);
    } else him.current?.leap();
  };
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    known.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = { x: e.clientX, y: e.clientY, far: 0 };
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const f = finger.current;
    // A mouse only has to pass over him.
    if (!f && e.pointerType !== "mouse") return;
    const [dx, dy] = f ? [e.clientX - f.x, e.clientY - f.y] : [e.movementX, e.movementY];
    if (f) finger.current = { x: e.clientX, y: e.clientY, far: f.far + Math.hypot(dx, dy) };
    known.current = true;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) him.current?.rub((dx + dy * 0.4) * (f ? 1 : 0.35));
  };
  const up = () => {
    // The click that follows a rub is not a tap.
    if (finger.current && finger.current.far > 8) setTimeout(() => (finger.current = null), 0);
    else finger.current = null;
  };

  return (
    <section ref={section} data-bear-outfits="" className="bear-room relative overflow-hidden bg-[#fbb40c] text-[#4a1c00]">
      <style href="bk-bear-outfits" precedence="bk-sections">{CSS}</style>
      <ScenePhoto src={`${PHOTOS}/room.webp`} wide={`${PHOTOS}/room-wide.webp`} priority />
      <div className={cn("bear-word absolute flex items-center", arabic ? "[direction:rtl]" : "[direction:ltr]")}>
        <h1 aria-label={word} className="relative w-full font-bk-display font-black leading-[1.25]" style={{ fontSize: largestType(word, { wide: "var(--wide)", high: "var(--high)", leading: 1.25, stretch: !arabic ? 1.12 : /\s/.test(word) ? 1.08 : 0.97 }) }}>
          <span ref={title} aria-hidden="true" className={cn("block", !/\s/.test(word) && "text-center lg:text-start")}>
            {word}
          </span>
          <span ref={laughs} aria-hidden="true" className="absolute start-0 top-1/2 block origin-center whitespace-nowrap [translate:0_-50%]" />
        </h1>
      </div>

      <div className="bear-spot absolute">
        <div ref={foot} aria-hidden="true" className="absolute inset-x-[2%] bottom-[-2.2%] h-[9%] bg-[radial-gradient(50%_50%_at_50%_50%,rgb(110_50_0/.75),rgb(130_60_0/.32)_55%,transparent)]" />
        <div ref={shade} aria-hidden="true" className="absolute inset-0 opacity-50 mix-blend-multiply [transform:translate3d(9.5%,1.5%,0)]" style={{ transformOrigin: FEET }}>
          <Image src={`${PHOTOS}/${SHADE.file}`} alt="" width={SHADE.w} height={SHADE.h} draggable={false} className="absolute max-w-none" style={SHADE.at} />
        </div>
        <div ref={bear} className="bear relative">
          <div className="bear-alive absolute inset-0">
            {clothes.map((c, i) => (i === on || i < packed ? <Piece key={c.outfit} part={BODY[c.outfit]} sizes="(min-width:1024px) 44vw, 90vw" priority={i === 0} className={i === on ? undefined : "invisible"} /> : null))}
            <div ref={top} className="bear-top absolute inset-0">
              <Piece part={HEAD} sizes="(min-width:1024px) 30vw, 62vw" priority />
              <Piece part={BLINK} sizes="30vw" className="bear-blink opacity-0" />
              <div ref={face} className="absolute inset-0 opacity-0 transition-opacity duration-75">
                <Piece part={LAUGH} sizes="(min-width:1024px) 17vw, 34vw" />
              </div>
              {clothes.some((c) => c.outfit === "party") && packed > 1 && <Piece part={BOW} sizes="20vw" className={now.outfit === "party" ? undefined : "invisible"} />}
            </div>
          </div>
          <button
            type="button"
            aria-label={`${tell(locale, "دغدغ الدب", "Tickle the bear", "ختوکەی ورچەکە بدە")}: ${now.label}`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onClick={() => !finger.current && tickle()}
            className="absolute inset-x-[4%] inset-y-0 cursor-grab touch-pan-y rounded-[40%] outline-offset-[-1rem] active:cursor-grabbing"
          />
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-[2.6%] flex justify-center lg:inset-x-auto lg:bottom-[12%] lg:right-[5vw]">
        <StoreLink
          key={landed}
          href={now.href}
          className={cn("bear-tag inline-flex h-14 items-center gap-2 rounded-full bg-bk-primary px-7 font-bk-display text-xl font-black text-bk-on-primary lg:h-[4.5rem] lg:px-11 lg:text-3xl", rtl && "flex-row-reverse", PRESSABLE)}
        >
          {now.label}
          <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl lg:text-3xl" />
        </StoreLink>
      </div>
    </section>
  );
}
