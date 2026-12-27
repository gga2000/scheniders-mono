"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { lettersOf } from "../../t7/gl";
import { Bar, Foot, MenuPhoto } from "../chrome.client";
import { FootName } from "../foot-name";
import { rootOf } from "../look-root";
import { pictureOf } from "../picture";
import { useFrames, useStill } from "../press";
import { Art, photosOf } from "../scene";
import { wordsOf } from "./on-floor";
import { fillPool, type Pool } from "./water";

const photo = photosOf("t5_ghatsa");
const S = rootOf("ghatsa");

// Every page ends in the pool, with the shop's name painted on its floor. The menu and a category's top stand on
// photos, so they keep the look's colours in a shop that changes its own; the
// bar's words go dark when its colour is light.
const CSS = `
${S}{--t4-head:800;--line5:1.24;--panel5:1.25rem;--round-line:.9rem;--t4-corner:1rem;--foot5:#04323a;--foot5-ink:#fff;--name5:#fff;--wa5:#ff8a3d;--wa5-ink:#06262c;--ask5:#ff8a3d;--ask5-ink:#06262c;--sheet:#f3fbfa;--sheet-alt:#d8efee;--sheet-ink:#06323a;--sheet-act:#07616c;--sheet-act-ink:#fff;--count5:#ff8a3d;--count5-ink:#06262c;--tape5:#04323a;--menu5:#075c67;--menu5-ink:#fff;--menu5-foot:#04323a}
@supports (color:oklch(from red l c h)){${S} .t5-head{color:oklch(from var(--bk-secondary) calc((.62 - l)*1000) 0 0)}}
${S} .bk-cat5{color:#fff}
${S} .bk-cat5::before{background:#075c67}
.bk-gf{position:relative;margin:-3.25rem -1.25rem 2.5rem;padding:clamp(3rem,16vw,7rem) 1.25rem clamp(3.5rem,18vw,8rem);overflow:hidden;touch-action:pan-y}
.bk-gf>:is(.bk-gf-floor,canvas){position:absolute;inset:0;width:100%;height:100%;z-index:-1}
.bk-gf-floor img{width:100%;height:100%;object-fit:cover;filter:brightness(.82) saturate(1.3)}
.bk-gf canvas{opacity:0;transition:opacity .6s}
.bk-gf[data-live] canvas{opacity:1}
.bk-gf h2{transition:opacity .4s .2s}
.bk-gf[data-live] h2{opacity:0}
${S} .t5-foot-in{isolation:isolate}
@media (min-width:900px){.bk-gf{margin:-5rem calc(50% - 50vw) 4rem;padding-inline:calc(50vw - 50%)}}
`;

function NameOnTheFloor({ name }: { name: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pool = useRef<Pool>(null);
  const idle = useRef(0);
  const [live, setLive] = useState(false);
  const still = useStill();

  const wake = useFrames(box, (ms) => {
    const water = pool.current;
    if (!water) return false;
    idle.current += ms;
    if (idle.current > 2200) {
      idle.current = 0;
      water.drop(Math.random() * water.size.x, Math.random() * water.size.y, 0.04, -0.2);
    }
    water.run(ms);
    water.paint(ms);
    return true;
  });

  // The foot is far below, so its water comes when the shopper gets near.
  useEffect(() => {
    const room = box.current;
    if (still || !room) return;
    let gone = false;
    const start = async () => {
      const title = room.querySelector("h2");
      const [, floor] = await Promise.all([title && lettersOf(title), pictureOf(photo("floor-wide"))]);
      if (gone || !canvas.current) return;
      pool.current = fillPool(canvas.current, { floor, sceneOf: (width, height) => Math.min(width, height * 1.3) });
      if (!pool.current) return;
      setLive(true);
      wake.current();
    };
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watcher.disconnect();
        // Tiles that do not arrive leave the photo and the plain letters.
        void start().catch(() => undefined);
      },
      { rootMargin: "400px" },
    );
    watcher.observe(room);
    return () => {
      gone = true;
      pool.current = null;
      watcher.disconnect();
    };
  }, [still, wake]);

  useEffect(() => {
    const room = box.current;
    const title = room?.querySelector("h2");
    if (!live || !room || !title) return;
    const print = () => pool.current?.say(wordsOf(title, room.getBoundingClientRect()));
    const watcher = new ResizeObserver(print);
    watcher.observe(title);
    return () => watcher.disconnect();
  }, [live, name]);

  const ripple = (event: PointerEvent) => {
    const water = pool.current;
    const area = box.current?.getBoundingClientRect();
    if (!water || !area) return;
    const down = event.type === "pointerdown";
    water.drop(((event.clientX - area.left) / area.width) * water.size.x, ((area.bottom - event.clientY) / area.height) * water.size.y, 0.05, down ? -0.5 : -0.09);
  };

  return (
    <div ref={box} className="bk-gf" data-live={live || undefined} onPointerDown={ripple} onPointerMove={ripple}>
      <div className="bk-gf-floor" aria-hidden="true">
        <Art tall={photo("floor-wide")} vw={[180, 100]} />
      </div>
      <canvas ref={canvas} aria-hidden="true" />
      <FootName name={name} />
    </div>
  );
}

export const GhatsaHeader = (props: LookHeaderProps) => (
  <Bar {...props} look="ghatsa" css={CSS} dark menuArt={<MenuPhoto src={photo("arm")} from={64} />} />
);
export const GhatsaFooter = (props: LookFooterProps) => <Foot {...props} drawName={(name) => <NameOnTheFloor name={name} />} />;
