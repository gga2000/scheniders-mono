"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, say, spelledRtl } from "../shared";

const CSS = `
.toy{position:absolute;will-change:transform;animation:toy-drop 760ms cubic-bezier(.3,1.35,.5,1) both;animation-delay:var(--d)}
@keyframes toy-drop{from{translate:0 -70vh;rotate:var(--r)}}
.toy-shade{background:radial-gradient(50% 50% at 50% 50%,rgb(20 60 100/.34),transparent)}
@media (prefers-reduced-motion:reduce){.toy{animation:none}}
`;

const PHOTOS = "/example-products/looks/t3_blocks";
/** Photographed wooden blocks and the paint that reads on each: the photo
 *  is fixed, so these do not follow the shop's colours. */
const BLOCKS = [
  { photo: "block-red", ink: "#fffaf0" },
  { photo: "block-yellow", ink: "#14204a" },
  { photo: "block-blue", ink: "#fffaf0" },
  { photo: "block-green", ink: "#fffaf0" },
  { photo: "block-pink", ink: "#14204a" },
];

/** One piece of the pile. Everything is measured in blocks: a block is one
 *  wide, and `up` is how high the piece stands over the floor. */
interface Piece {
  photo: string;
  left: number;
  up: number;
  wide: number;
  high: number;
  letter?: string;
  ink?: string;
}

/** The word on the floor in reading order, and a small castle on top. */
function pile(letters: string[], fromRight: boolean): { pieces: Piece[]; width: number; height: number } {
  const floor = fromRight ? [...letters].reverse() : letters;
  const width = Math.max(floor.length, 3);
  const k = width < 4 ? 0.8 : 1;
  const start = (width - floor.length) / 2;
  const top = floor.length > 0 ? 1 : 0;
  const at = (centre: number, wide: number) => width * centre - (wide * k) / 2;
  const piece = (photo: string, centre: number, up: number, wide: number, high: number): Piece => ({
    photo,
    left: at(centre, wide),
    up: top + up * k,
    wide: wide * k,
    high: high * k,
  });
  const pieces: Piece[] = [
    ...floor.map((letter, i) => ({ ...BLOCKS[i % BLOCKS.length], letter, left: start + i, up: 0, wide: 0.99, high: 1.03 })),
    piece("drum", 0.15, 0, 0.56, 0.9),
    piece("arch", 0.475, 0, 1.55, 1.135),
    piece("roof", 0.84, 0, 1.12, 0.975),
    piece("ball", 0.15, 0.87, 0.62, 0.6),
    piece("half", 0.475, 1.08, 1.16, 0.865),
  ];
  return { pieces, width, height: top + 1.95 * k };
}

export function LetterBlocksClient({
  heading,
  sub,
  letters,
  button,
  href,
  locale,
}: {
  heading: string;
  sub: string;
  letters: string[];
  button: string;
  href: string;
  locale: LocaleCode;
}) {
  const rtl = readsRtl(locale);
  const { pieces, width, height } = pile(letters, spelledRtl(letters.join("")));
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  /** One knock: every piece is thrown away from the hit, falls, bounces on
   *  the floor, and after a moment is pulled back to its place. Nothing
   *  runs between knocks. */
  const knock = (hit: Piece) => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    cancelAnimationFrame(frame.current);
    const nodes = Array.from(el.querySelectorAll<HTMLElement>(".toy"));
    const size = el.offsetWidth / width;
    const bodies = pieces.map((p) => {
      const dx = p.left + p.wide / 2 - hit.left - hit.wide / 2;
      const dy = p.up - hit.up;
      const near = 1 / (0.7 + Math.hypot(dx, dy) * 0.5);
      return {
        x: 0,
        y: 0,
        a: 0,
        vx: (dx * 3.2 + (Math.random() - 0.5) * 5) * near * size,
        vy: -(7 + dy * 2.4 + Math.random() * 3) * near * size,
        va: (dx * 90 + (Math.random() - 0.5) * 420) * near,
        floor: p.up * size,
      };
    });
    const start = performance.now();
    let last = start;
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      const home = now - start > 950;
      let moving = false;
      bodies.forEach((b, i) => {
        if (home) {
          b.vx += (-b.x * 90 - b.vx * 13) * dt;
          b.vy += (-b.y * 90 - b.vy * 13) * dt;
          b.va += (-b.a * 90 - b.va * 13) * dt;
        } else {
          b.vy += 26 * size * dt;
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.a += b.va * dt;
        if (!home && b.y > b.floor) {
          b.y = b.floor;
          b.vy *= -0.42;
          b.vx *= 0.7;
          b.va *= 0.55;
        }
        if (Math.abs(b.x) + Math.abs(b.y) + Math.abs(b.a) + Math.abs(b.vx) + Math.abs(b.vy) > 0.6) moving = true;
        nodes[i].style.transform = `translate(${b.x}px,${b.y}px) rotate(${b.a}deg)`;
      });
      if (moving && now - start < 3500) frame.current = requestAnimationFrame(step);
      else nodes.forEach((n) => (n.style.transform = ""));
    };
    frame.current = requestAnimationFrame(step);
  };

  const units = (n: number) => `calc(var(--s) * ${n.toFixed(3)})`;
  return (
    <section data-letter-blocks="" className="relative overflow-hidden bg-gradient-to-b from-[#cdebfc] to-[#e8f6fe] text-[#14204a]">
      <style href="bk-letter-blocks" precedence="bk-sections">{CSS}</style>
      <div className={cn("relative mx-auto max-w-[80rem] lg:flex lg:min-h-[min(82svh,46rem)] lg:items-center lg:justify-between lg:gap-10 lg:px-14", rtl && "lg:flex-row-reverse")}>
        <div className={cn("flex flex-col px-6 pt-6 lg:px-0 lg:pb-16 lg:pt-0", rtl ? "items-end text-right" : "items-start text-left")}>
          <h1 className="font-bk-display text-[3.7rem] font-extrabold leading-[1.15] tracking-[-0.02em] lg:text-[7.25rem]">{heading}</h1>
          {sub && <p className="mt-1 text-[1.1rem] font-medium lg:mt-3 lg:text-2xl">{sub}</p>}
          {button && (
            <StoreLink href={href} className={cn("mt-5 flex min-h-14 items-center rounded-full bg-bk-primary px-8 text-[1.05rem] font-bold text-bk-on-primary lg:mt-9 lg:min-h-16 lg:px-11 lg:text-xl", PRESSABLE)}>
              {button}
            </StoreLink>
          )}
        </div>
        <div
          ref={box}
          className="relative mx-auto mb-9 mt-6 shrink-0 [--s:calc(min(86vw,25rem)/var(--w))] lg:mx-0 lg:mb-0 lg:mt-16 lg:[--s:calc(37rem/var(--w))]"
          style={{ "--w": width, width: units(width), height: units(height) } as CSSProperties}
        >
          <span aria-hidden="true" className="toy-shade absolute -bottom-[4%] -left-[4%] h-[9%] w-[108%]" />
          {pieces.map((p, i) => {
            const style = {
              left: units(p.left),
              bottom: units(p.up),
              width: units(p.wide),
              height: units(p.high),
              "--d": `${100 + p.up * 170 + (i % 4) * 50}ms`,
              "--r": `${i % 2 ? 24 : -20}deg`,
            } as CSSProperties;
            return (
              <button key={i} type="button" onClick={() => knock(p)} aria-label={say(locale, "وقّع المكعبات", "Knock the blocks")} className="toy cursor-pointer" style={style}>
                <FillPhoto src={`${PHOTOS}/${p.photo}.webp`} sizes="(min-width:1024px) 230px, 36vw" priority className="object-fill" />
                {p.letter && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 top-[6%] flex items-center justify-center font-bk-display font-extrabold leading-none"
                    style={{ color: p.ink, fontSize: "calc(var(--s) * .62)" }}
                  >
                    {p.letter}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
