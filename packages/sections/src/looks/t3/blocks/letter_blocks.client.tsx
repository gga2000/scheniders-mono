"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, say, spelledRtl, type SlimProduct } from "../shared";
import { paintAt } from "./paint";

const CSS = `
.toy{position:absolute;width:var(--s);height:var(--s);will-change:transform;animation:toy-drop 700ms cubic-bezier(.3,1.5,.5,1) both;animation-delay:var(--d)}
.toy-face{position:absolute;inset:0;border-radius:9%;background:var(--face);box-shadow:inset 0 0 0 calc(var(--s)*.055) rgb(255 255 255/.2),inset 0 calc(var(--s)*-.05) calc(var(--s)*.09) rgb(0 0 0/.16)}
.toy::before,.toy::after{content:"";position:absolute}
.toy::before{left:0;bottom:calc(100% - 1px);width:100%;height:18%;background:var(--top);transform:skewX(-45deg);transform-origin:bottom left;border-radius:6% 6% 0 0/20% 20% 0 0}
.toy::after{left:calc(100% - 1px);top:0;width:18%;height:100%;background:var(--side);transform:skewY(-45deg);transform-origin:top left;border-radius:0 6% 6% 0/0 3% 3% 0}
@keyframes toy-drop{from{translate:0 -60vh;rotate:var(--r)}}
.pile-shadow{background:radial-gradient(50% 50% at 50% 50%,rgb(15 30 74/.38),transparent)}
@media (prefers-reduced-motion:reduce){.toy{animation:none}}
`;

interface Toy {
  key: string;
  /** Place in blocks: from the left, and up from the floor. */
  col: number;
  row: number;
  tilt: number;
  letter?: string;
  product?: SlimProduct;
}

/** Letters on the floor in reading order, then toys narrowing upwards. */
function pile(letters: string[], products: SlimProduct[], fromRight: boolean): { toys: Toy[]; width: number; height: number } {
  const floor = fromRight ? [...letters].reverse() : letters;
  const width = Math.max(floor.length, 3);
  const toys: Toy[] = floor.map((letter, i) => ({ key: `l${i}`, letter, col: i + (width - floor.length) / 2, row: 0, tilt: [0, -2, 1.5, 0, -1][i] ?? 0 }));
  let left = products;
  let row = 1;
  for (let across = width - 1; across > 0 && left.length > 0; across--) {
    const here = left.slice(0, across);
    left = left.slice(across);
    here.forEach((product, i) =>
      toys.push({ key: product.id, product, col: i + (width - here.length) / 2 + (row === 2 ? 0.12 : 0), row, tilt: [1.5, 0, -2, 1][(i + row) % 4] }),
    );
    row++;
  }
  return { toys, width, height: row };
}

export function LetterBlocksClient({
  heading,
  letters,
  button,
  href,
  products,
  locale,
}: {
  heading: string;
  letters: string[];
  button: string;
  href: string;
  products: SlimProduct[];
  locale: LocaleCode;
}) {
  const rtl = readsRtl(locale);
  const { toys, width, height } = pile(letters, products, spelledRtl(letters.join("")));
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  /** One knock: every block is thrown away from the hit, falls, bounces on
   *  the floor, and after a moment is pulled back to its place. Nothing
   *  runs between knocks. */
  const knock = (hit: Toy) => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    cancelAnimationFrame(frame.current);
    const nodes = Array.from(el.querySelectorAll<HTMLElement>(".toy"));
    const size = nodes[0]?.offsetWidth ?? 80;
    const bodies = toys.map((t) => {
      const dx = t.col - hit.col;
      const dy = t.row - hit.row;
      const near = 1 / (0.7 + Math.hypot(dx, dy) * 0.5);
      return {
        x: 0,
        y: 0,
        a: 0,
        vx: (dx * 3.2 + (Math.random() - 0.5) * 5) * near * size,
        vy: -(7 + dy * 2.4 + Math.random() * 3) * near * size,
        va: (dx * 90 + (Math.random() - 0.5) * 420) * near,
        floor: t.row * size,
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
        nodes[i].style.transform = `translate(${b.x}px,${b.y}px) rotate(${b.a + toys[i].tilt}deg)`;
      });
      if (moving && now - start < 3500) frame.current = requestAnimationFrame(step);
      else nodes.forEach((n, i) => (n.style.transform = `rotate(${toys[i].tilt}deg)`));
    };
    frame.current = requestAnimationFrame(step);
  };

  return (
    <section className="relative overflow-hidden bg-[#5cbcf6] text-[#0f1e4a]">
      <style href="bk-letter-blocks" precedence="bk-sections">{CSS}</style>
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-24 bg-[#3fa3e2] lg:h-36" />
      <div className={cn("relative mx-auto max-w-6xl lg:flex lg:min-h-[43rem] lg:items-center lg:gap-10 lg:px-8", rtl && "lg:flex-row-reverse")}>
        <div className={cn("flex items-end justify-between gap-3 px-5 pt-6 lg:flex-1 lg:flex-col lg:px-0 lg:pt-0", rtl ? "flex-row-reverse text-right lg:items-end" : "text-left lg:items-start")}>
          <h1 className="max-w-[6ch] font-bk-display text-[clamp(3.9rem,21vw,5.6rem)] font-extrabold leading-[1.22] tracking-tight lg:text-[9rem]">{heading}</h1>
          {button && (
            <StoreLink href={href} className={cn("mb-1.5 flex min-h-12 shrink-0 items-center rounded-2xl bg-[#e8382b] px-5 font-bold text-[#fffaf0] shadow-[0_6px_0_#a8231a] lg:mt-8 lg:min-h-16 lg:px-9 lg:text-2xl", PRESSABLE)}>
              {button}
            </StoreLink>
          )}
        </div>
        <div
          ref={box}
          className="relative mx-auto mb-7 mt-14 shrink-0 [--s:calc(min(88vw,24rem)/var(--w))] lg:mb-14 lg:mt-24 lg:[--s:calc(36rem/var(--w))]"
          style={{ "--w": width + 0.2, width: `calc(var(--s) * ${width + 0.2})`, height: `calc(var(--s) * ${height + 0.1})` } as CSSProperties}
        >
          <span aria-hidden="true" className="pile-shadow absolute -bottom-4 left-0 h-8 w-[112%]" />
          {toys.map((t, i) => {
            const paint = paintAt(t.letter ? i : i + 1);
            const style = {
              left: `calc(var(--s) * ${t.col})`,
              bottom: `calc(var(--s) * ${t.row})`,
              transform: `rotate(${t.tilt}deg)`,
              "--face": paint.face,
              "--side": paint.side,
              "--top": paint.top,
              "--d": `${120 + t.row * 160 + (i % 4) * 50}ms`,
              "--r": `${i % 2 ? 24 : -20}deg`,
            } as CSSProperties;
            if (t.product) {
              return (
                <StoreLink key={t.key} href={t.product.href} aria-label={t.product.name} className="toy block" style={style}>
                  <span className="toy-face block" />
                  <span className="absolute inset-[7%] overflow-hidden rounded-[7%]">
                    {t.product.image && <FillPhoto src={t.product.image} sizes="(min-width:1024px) 150px, 24vw" priority />}
                  </span>
                </StoreLink>
              );
            }
            return (
              <button key={t.key} type="button" onClick={() => knock(t)} aria-label={say(locale, "وقّع المكعبات", "Knock the blocks")} className="toy cursor-pointer" style={style}>
                <span aria-hidden="true" className="toy-face flex items-center justify-center font-bk-display font-extrabold leading-none" style={{ color: paint.ink, fontSize: "calc(var(--s) * .66)" }}>
                  {t.letter}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
