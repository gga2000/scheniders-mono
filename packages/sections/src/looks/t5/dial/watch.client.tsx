"use client";

import { useEffect, useId, useRef, type CSSProperties, type PointerEvent } from "react";
import { DIAL, face, half, HOUR, HOUR_GLOW, MINUTE, MINUTE_GLOW, whole } from "./hands";
import { buzz, clamp, ease, useFrames, useStill } from "../press";
import { Art } from "../scene";

/* The watch photo is 1536 by 3656. Everything on the dial is drawn in those
   units, so the hands keep their place at any size. */
const PHOTO = { width: 1536, height: 3656 };
const CENTRE = { x: 721.5, y: 1899 };
const DAY = 24 * 60;
const TEN_PAST_TEN = 10 * 60 + 9;
/** Baghdad is three hours ahead of UTC the whole year. */
const BAGHDAD = 180;
/** How far the hands run for each pixel the crown is pulled, in minutes. */
const PULL = 2.4;

export interface WatchArt {
  watch: string;
  shadow: string;
  lume: string;
  crown: string;
}

/** 0 by day, 1 at night, with a dusk and a dawn between them. */
export function nightAt(minutes: number): number {
  const hour = (((minutes / 60) % 24) + 24) % 24;
  if (hour < 5) return 1;
  if (hour < 7) return 1 - (hour - 5) / 2;
  if (hour < 17.5) return 0;
  if (hour < 19.5) return (hour - 17.5) / 2;
  return 1;
}

function clock(minutes: number): string {
  const whole = ((Math.round(minutes) % DAY) + DAY) % DAY;
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
}

export interface WatchProps {
  /** Printed on the dial. */
  brand: string;
  crownLabel: string;
  hint: string;
  /** After sunset the wall goes dark and the numerals glow. */
  glow: boolean;
  art: WatchArt;
}

/**
 * A photographed watch that keeps Baghdad time. Pull the crown and the hours
 * run; past sunset the section goes dark and the numerals glow.
 */
export function Watch({ brand, crownLabel, hint, glow, art }: WatchProps) {
  const root = useRef<HTMLDivElement>(null);
  const crown = useRef<HTMLDivElement>(null);
  const ridges = useRef<HTMLImageElement>(null);
  const seconds = useRef<SVGSVGElement>(null);
  const hours = useRef<(SVGGElement | null)[]>([]);
  const minutes = useRef<(SVGGElement | null)[]>([]);
  const faces = useRef<(SVGPolygonElement | null)[]>([]);
  const time = useRef({ shown: TEN_PAST_TEN, pulled: 0, held: false, from: 0, started: 0, drawn: -1, y: 0 });
  const still = useStill();
  const hintId = useId();

  const now = () => (Date.now() / 60000 + BAGHDAD) % DAY;

  // The ridges on the crown move by one ridge at most, then start again.
  const roll = (value: number) => {
    const step = (((value / 14) % 1) + 1) % 1;
    if (ridges.current) ridges.current.style.transform = `translateY(${(-step * 3.55).toFixed(2)}%)`;
  };

  const draw = (value: number) => {
    const t = time.current;
    if (Math.abs(value - t.drawn) < 0.02) return;
    t.drawn = value;
    const hourAngle = (value / 720) * Math.PI * 2;
    const minuteAngle = ((value % 60) / 60) * Math.PI * 2;
    for (const g of hours.current) g?.setAttribute("transform", `rotate(${(hourAngle * 180) / Math.PI})`);
    for (const g of minutes.current) g?.setAttribute("transform", `rotate(${(minuteAngle * 180) / Math.PI})`);
    [face(hourAngle, -1), face(hourAngle, 1), face(minuteAngle, -1), face(minuteAngle, 1)].forEach((fill, i) =>
      faces.current[i]?.setAttribute("fill", fill),
    );
    const section = root.current?.closest<HTMLElement>("[data-crown-dial]");
    section?.style.setProperty("--night", (glow ? nightAt(value) : 0).toFixed(3));
    crown.current?.setAttribute("aria-valuenow", String(Math.round(((value % DAY) + DAY) % DAY)));
    crown.current?.setAttribute("aria-valuetext", clock(value));
  };

  const wake = useFrames(root, (_, stamp) => {
    const t = time.current;
    const target = now();
    if (t.held) {
      draw(t.from + t.pulled);
      return true;
    }
    if (t.started === 0) {
      // First look: the hands leave ten past ten and run to the hour in Baghdad.
      t.started = stamp;
      t.from = t.shown;
    }
    const run = still ? 1 : ease((stamp - t.started) / 1700);
    const ahead = (((target - t.from) % DAY) + DAY) % DAY;
    const way = ahead > DAY / 2 ? ahead - DAY : ahead;
    t.shown = t.from + way * run;
    draw(t.shown);
    roll(t.shown);
    return run < 1;
  });

  useEffect(() => {
    if (seconds.current) seconds.current.style.animationDelay = `${-((Date.now() / 1000) % 60)}s`;
    const id = setInterval(() => wake.current(), 5000);
    return () => clearInterval(id);
  }, [wake]);

  const press = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const t = time.current;
    t.held = true;
    t.from = t.shown;
    t.pulled = 0;
    root.current?.setAttribute("data-held", "");
    root.current?.closest("[data-crown-dial]")?.setAttribute("data-played", "");
    buzz(8);
    t.y = event.clientY;
    wake.current();
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const t = time.current;
    if (!t.held) return;
    const pulled = clamp((event.clientY - t.y) * -PULL, -DAY, DAY);
    if (Math.floor(pulled / 60) !== Math.floor(t.pulled / 60)) buzz(4);
    t.pulled = pulled;
    t.shown = t.from + pulled;
    roll(pulled);
  };
  const release = () => {
    const t = time.current;
    if (!t.held) return;
    t.held = false;
    t.started = 0;
    root.current?.removeAttribute("data-held");
    wake.current();
  };

  return (
    <div className="bk-cd-watch" ref={root}>
      <Art className="bk-cd-shadow" tall={art.shadow} vw={[40, 20]} />
      <Art className="bk-cd-photo" tall={art.watch} vw={[100, 45]} eager />
      <span className="bk-cd-brand" translate="no" style={{ "--n": Math.max(4, brand.length) } as CSSProperties}>
        {brand}
      </span>
      <svg className="bk-cd-hands bk-cd-cast" viewBox={`0 0 ${PHOTO.width} ${PHOTO.height}`} aria-hidden="true">
        <g transform={`translate(${CENTRE.x + 18} ${CENTRE.y + 27})`}>
          <g ref={(g) => void (hours.current[0] = g)} transform="rotate(304)">
            <polygon points={whole(HOUR)} />
          </g>
          <g ref={(g) => void (minutes.current[0] = g)} transform="rotate(54)">
            <polygon points={whole(MINUTE)} />
          </g>
        </g>
      </svg>
      <svg className="bk-cd-hands" viewBox={`0 0 ${PHOTO.width} ${PHOTO.height}`} aria-hidden="true">
        <g transform={`translate(${CENTRE.x} ${CENTRE.y})`}>
          <g ref={(g) => void (hours.current[1] = g)} transform="rotate(304)">
            <polygon ref={(p) => void (faces.current[0] = p)} points={half(HOUR, "left")} fill="#e8ece9" />
            <polygon ref={(p) => void (faces.current[1] = p)} points={half(HOUR, "right")} fill="#6d7370" />
          </g>
          <g ref={(g) => void (minutes.current[1] = g)} transform="rotate(54)">
            <polygon ref={(p) => void (faces.current[2] = p)} points={half(MINUTE, "left")} fill="#c9cecb" />
            <polygon ref={(p) => void (faces.current[3] = p)} points={half(MINUTE, "right")} fill="#8a908d" />
          </g>
        </g>
      </svg>
      <svg
        className="bk-cd-seconds"
        ref={seconds}
        viewBox={`${-DIAL} ${-DIAL} ${DIAL * 2} ${DIAL * 2}`}
        aria-hidden="true"
      >
        <line x1="0" y1={DIAL * 0.24} x2="0" y2={-DIAL * 0.88} />
        <circle r={DIAL * 0.05} />
        <circle className="bk-cd-pin" r={DIAL * 0.022} />
      </svg>
      <div className="bk-cd-night" aria-hidden="true" />
      {glow && <Art className="bk-cd-lume" tall={art.lume} vw={[85, 38]} />}
      <svg className="bk-cd-hands bk-cd-lit" viewBox={`0 0 ${PHOTO.width} ${PHOTO.height}`} aria-hidden="true">
        <g transform={`translate(${CENTRE.x} ${CENTRE.y})`}>
          <g ref={(g) => void (hours.current[2] = g)} transform="rotate(304)">
            <polygon points={whole(HOUR_GLOW)} />
          </g>
          <g ref={(g) => void (minutes.current[2] = g)} transform="rotate(54)">
            <polygon points={whole(MINUTE_GLOW)} />
          </g>
        </g>
      </svg>
      <div
        ref={crown}
        className="bk-cd-crown"
        role="slider"
        tabIndex={0}
        aria-label={crownLabel}
        aria-describedby={hintId}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={DAY - 1}
        aria-valuenow={TEN_PAST_TEN}
        aria-valuetext={clock(TEN_PAST_TEN)}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(event) => {
          const step = event.key === "ArrowUp" ? 30 : event.key === "ArrowDown" ? -30 : 0;
          if (step === 0) return;
          event.preventDefault();
          const t = time.current;
          t.held = true;
          t.from = t.shown + step;
          t.shown = t.from;
          t.pulled = 0;
          roll(t.from);
          wake.current();
        }}
        onBlur={release}
      >
        <span className="bk-cd-knob">
          <img src={art.crown} alt="" draggable={false} />
          <span className="bk-cd-ridges">
            <img ref={ridges} src={art.crown} alt="" draggable={false} />
          </span>
        </span>
        <span className="bk-cd-hint" id={hintId}>
          <svg viewBox="0 0 18 40" aria-hidden="true">
            <path d="M9 3v34M3 9l6-6 6 6M3 31l6 6 6-6" />
          </svg>
          {hint}
        </span>
      </div>
    </div>
  );
}
