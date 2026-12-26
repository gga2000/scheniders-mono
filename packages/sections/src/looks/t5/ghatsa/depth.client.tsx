"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import type { Choice } from "../facts";
import { wayOf } from "../hero";
import { useStill } from "../press";
import { Art } from "../scene";
import { Picks, SeeAll } from "../stage";
import { useStops } from "../stops";

export interface DepthStop {
  metres: number;
  name: string;
  items: Choice[];
}

export interface DepthProps {
  stops: DepthStop[];
  /** From the surface down to the dark, in one long photo. */
  strip: string;
  watch: string;
  unit: string;
  sliderLabel: string;
  seeAll: string;
  rtl: boolean;
  children: ReactNode;
}

/** Where the middle of each stop lies in the long photo. */
const MIDDLES = [0.157, 0.391, 0.613, 0.852];

const between = (values: readonly number[], at: number) => {
  const from = values[Math.floor(at)] ?? 0;
  return from + ((values[Math.ceil(at)] ?? from) - from) * (at % 1);
};

/** Pull the watch down its line, and the sea goes from a wet hand at the
 *  surface to a diver in the dark. */
export function Depth({ stops, strip, watch, unit, sliderLabel, seeAll, rtl, children }: DepthProps) {
  const { at, stop: chosen, held, input, hold, moveTo, settle, goTo } = useStops(stops.length, 0);
  const box = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const grabbed = useRef(0);
  const [shown, setShown] = useState(false);
  const still = useStill();
  const last = stops.length - 1;

  // It sinks to the second stop by itself the first time it is seen, so the
  // shopper knows there is somewhere to go.
  const sink = useRef(goTo);
  useEffect(() => {
    if (still || shown || !box.current) return;
    let id = 0;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watcher.disconnect();
        id = window.setTimeout(() => {
          setShown(true);
          sink.current(1);
        }, 700);
      },
      { threshold: 0.6 },
    );
    watcher.observe(box.current);
    return () => {
      watcher.disconnect();
      window.clearTimeout(id);
    };
  }, [still, shown]);

  const stop = stops[chosen];
  if (!stop) return null;
  const metres = Math.round(between(stops.map((s) => s.metres), at));

  const depthOf = (event: PointerEvent) => {
    const room = line.current?.getBoundingClientRect();
    return room ? ((event.clientY - room.top) / room.height) * last : 0;
  };

  return (
    <div ref={box} className={cn("bk-wd-sea", !rtl && "bk-wd-ltr")} style={{ "--deep": between(MIDDLES, at) } as CSSProperties}>
      <div className="bk-wd-water" aria-hidden="true">
        <Art tall={strip} vw={[100, 46]} />
      </div>
      <div className={cn("bk-s5-ui", wayOf(rtl))}>
        <div>
          {children}
          <p className="bk-wd-metres">
            <b>{metres}</b> <span>{unit}</span>
          </p>
          <p key={stop.metres} className="bk-wd-name" aria-live="polite">
            {stop.name}
          </p>
        </div>
        <div key={stop.metres}>{stop.items.length > 0 ? <Picks items={stop.items} /> : <SeeAll>{seeAll}</SeeAll>}</div>
      </div>
      <div ref={line} className="bk-wd-line" data-side={rtl ? "left" : "right"}>
        {stops.map(({ metres: mark }, i) => (
          <button
            key={mark}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="bk-wd-mark"
            style={{ top: `${(i / last) * 100}%` }}
            data-on={i === chosen || undefined}
            onClick={() => {
              setShown(true);
              goTo(i);
            }}
          >
            {mark}
          </button>
        ))}
        <input {...input} className="bk-wd-range" aria-label={sliderLabel} aria-valuetext={`${metres} ${unit}, ${stop.name}`} />
        <div
          className="bk-wd-watch"
          style={{ top: `${(at / last) * 100}%` }}
          data-held={held || undefined}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            grabbed.current = at - depthOf(event);
            setShown(true);
            hold();
          }}
          onPointerMove={(event) => {
            if (held) moveTo(depthOf(event) + grabbed.current);
          }}
          onPointerUp={settle}
          onPointerCancel={settle}
        >
          <Art tall={watch} vw={[22, 9]} />
        </div>
      </div>
    </div>
  );
}
