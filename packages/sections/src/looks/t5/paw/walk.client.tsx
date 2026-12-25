"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { wayOf } from "../hero";
import { buzz, clamp, ease, useFrames, useStill } from "../press";

export interface Bag {
  id: string;
  kilos: number;
  /** The product behind the bag, when the shop sells one of this weight. */
  title?: string;
  price?: string;
  href?: string;
}

export interface Eater {
  id: string;
  label: string;
  weightLabel: string;
  /** Lightest, heaviest and usual weight, in kilos. */
  from: number;
  to: number;
  usual: number;
  /** A calm house pet needs its resting energy times this. */
  factor: number;
  /** What it can be fed from, lightest first. */
  bags: Bag[];
}

/** Dry food carries about 3.6 kcal in a gram. */
const KCAL_PER_KILO = 3600;
const MOST_PRINTS = 260;

/** Days a bag lasts: resting energy is 70 kcal times weight to the power of three quarters. */
export function daysOf(kilos: number, weight: number, factor: number): number {
  return Math.max(1, Math.round((kilos * KCAL_PER_KILO) / (70 * weight ** 0.75 * factor)));
}

/** The word after the number. Arabic counts three to ten with a plural of its own. */
export interface DayWords {
  one: string;
  few: string;
  many: string;
}
const wordFor = (days: number, words: DayWords) => (days === 1 ? words.one : days >= 3 && days <= 10 ? words.few : words.many);

/** A path that winds through the box from the bottom to the top: straight rows, round turns. */
function pathThrough(width: number, height: number, mirrored: boolean) {
  const edge = Math.min(width, height) * 0.12;
  const rows = clamp(Math.round(height / (width * 0.3)) + (width > 560 ? 1 : 0), 2, 4);
  const radius = (height - edge * 2) / (rows - 1) / 2;
  const straight = Math.max(0, width - edge * 2 - radius * 2);
  const turn = Math.PI * radius;
  const left = edge + radius;
  return {
    total: rows * straight + (rows - 1) * turn,
    at(distance: number) {
      const row = Math.min(rows - 1, Math.floor(distance / (straight + turn)));
      const along = distance - row * (straight + turn);
      const way = row % 2 === 0 ? 1 : -1;
      const y = height - edge - row * radius * 2;
      let x: number;
      let up = 0;
      let angle = way === 1 ? 0 : Math.PI;
      if (along <= straight || row === rows - 1) {
        x = way === 1 ? left + along : left + straight - along;
      } else {
        const round = ((along - straight) / turn) * Math.PI;
        x = (way === 1 ? left + straight : left) + way * Math.sin(round) * radius;
        up = radius - Math.cos(round) * radius;
        angle -= way * round;
      }
      return mirrored ? { x: width - x, y: y - up, turn: Math.PI - angle } : { x, y: y - up, turn: angle };
    },
  };
}

export interface WalkProps {
  eaters: Eater[];
  paw: string;
  day: DayWords;
  kilo: string;
  note: string;
  bagsLabel: string;
  eatersLabel: string;
  rtl: boolean;
  children: ReactNode;
}

/** How long a bag lasts, drawn as a walk: one paw print for each day. */
export function Walk({ eaters, paw, day, kilo, note, bagsLabel, eatersLabel, rtl, children }: WalkProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const print = useRef<HTMLImageElement>(null);
  const [bagId, setBagId] = useState<string>();
  const [eaterId, setEaterId] = useState(eaters[0]?.id);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const still = useStill();
  const eater = eaters.find((item) => item.id === eaterId) ?? eaters[0];
  const bags = eater?.bags ?? [];
  const bag = bags.find((item) => item.id === bagId) ?? bags[Math.min(1, bags.length - 1)];
  const weight = eater ? (weights[eater.id] ?? eater.usual) : 1;
  const days = bag && eater ? daysOf(bag.kilos, weight, eater.factor) : 0;
  const walk = useRef({ shown: 0, from: 0, to: days, started: 0, seen: false });

  const draw = (count: number) => {
    const sheet = canvas.current;
    const image = print.current;
    const pen = sheet?.getContext("2d");
    if (!sheet || !pen || !image?.complete || image.naturalWidth === 0) return;
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    const width = sheet.offsetWidth;
    const height = sheet.offsetHeight;
    if (sheet.width !== Math.round(width * sharp)) sheet.width = Math.round(width * sharp);
    if (sheet.height !== Math.round(height * sharp)) sheet.height = Math.round(height * sharp);
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    pen.clearRect(0, 0, width, height);
    const path = pathThrough(width, height, rtl);
    const prints = Math.min(MOST_PRINTS, count);
    if (prints < 0.5) return;
    const gap = Math.min(path.total / prints, Math.min(width, height) * 0.16);
    const size = clamp(gap * 1.45, 9, Math.min(width, height) * 0.15);
    for (let i = 0; i < Math.ceil(prints); i++) {
      const step = path.at((i + 0.5) * gap);
      const side = (i % 2 ? 1 : -1) * size * 0.32;
      pen.save();
      pen.globalAlpha = clamp(prints - i, 0, 1);
      pen.translate(step.x - Math.sin(step.turn) * side, step.y + Math.cos(step.turn) * side);
      pen.rotate(step.turn + Math.PI / 2);
      pen.drawImage(image, -size / 2, -size / 2, size, size);
      pen.restore();
    }
  };

  const wake = useFrames(canvas, (_, now) => {
    const w = walk.current;
    if (!w.seen) {
      w.seen = true;
      w.started = now;
      w.from = 0;
    }
    if (w.started === 0) w.started = now;
    const long = w.from === 0 ? 1500 : 420;
    const t = still ? 1 : clamp((now - w.started) / long, 0, 1);
    w.shown = w.from + (w.to - w.from) * ease(t);
    draw(w.shown);
    return t < 1;
  });

  useEffect(() => {
    const w = walk.current;
    w.to = days;
    if (!w.seen) return;
    w.from = w.shown;
    w.started = 0;
    wake.current();
  }, [days, wake]);

  useEffect(() => {
    const sheet = canvas.current;
    const image = print.current;
    if (!sheet || !image) return;
    const again = () => draw(walk.current.shown);
    const resized = new ResizeObserver(again);
    resized.observe(sheet);
    image.addEventListener("load", again);
    return () => {
      resized.disconnect();
      image.removeEventListener("load", again);
    };
  }, []);

  if (!bag || !eater) return null;
  return (
    <div className={cn("bk-s5-ui bk-fd-ui", wayOf(rtl))}>
      <div className="bk-fd-head">
        {children}
        <p className="bk-fd-days" data-rtl={rtl || undefined} aria-live="polite">
          {days} <small>{wordFor(days, day)}</small>
        </p>
      </div>
      <div className="bk-fd-walk" aria-hidden="true">
        <canvas ref={canvas} />
        <img ref={print} src={paw} alt="" hidden />
      </div>
      <div className="bk-fd-panel">
        {bag.title && bag.href && (
          <StoreLink className="bk-fd-bag" href={bag.href}>
            <b>{bag.title}</b>
            <bdi>{bag.price}</bdi>
          </StoreLink>
        )}
        {bags.length > 1 && (
          <div className="bk-fd-choice" role="group" aria-label={bagsLabel}>
            {bags.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={item.id === bag.id}
                onClick={() => {
                  setBagId(item.id);
                  buzz(8);
                }}
              >
                {item.kilos} {kilo}
              </button>
            ))}
          </div>
        )}
        <div className="bk-fd-line">
          {eaters.length > 1 && (
            <div role="group" aria-label={eatersLabel}>
              {eaters.map((item) => (
                <button key={item.id} type="button" aria-pressed={item.id === eater.id} onClick={() => setEaterId(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
          )}
          <output>
            <span>{eater.weightLabel}</span> {weight} {kilo}
          </output>
        </div>
        <input
          className="bk-s5-range"
          type="range"
          dir="ltr"
          aria-label={eater.weightLabel}
          min={eater.from}
          max={eater.to}
          step={0.5}
          value={weight}
          style={{ "--at": `${((weight - eater.from) / (eater.to - eater.from)) * 100}%` } as CSSProperties}
          onChange={(event) => setWeights({ ...weights, [eater.id]: Number(event.target.value) })}
        />
        {note && <p data-i18n-field="note_i18n">{note}</p>}
      </div>
    </div>
  );
}
