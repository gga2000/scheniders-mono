"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { DragHint, HeroWords } from "../hero";
import { pictureOf } from "../picture";
import { buzz, clamp, useFrames, useStill } from "../press";

/** Pictures between one watch and the next. */
const STEPS = 24;
/** Turns to one finger across the scene. */
const REACH = 1.35;
/** A press that moves less than this, in pixels, is a tap. */
const TAP = 6;

const SCREEN = { width: 1080, height: 1920 };
/** The strip at the edge of the film that colours the wall beside it. */
const EDGE = 0.06;

/** Which of `count` a turn stands on, however far round it went. */
const nth = (turn: number, count: number) => ((turn % count) + count) % count;

/** The pictures of one turn come in one file: how many there are, the length
 *  of each, then the pictures themselves. */
async function picturesIn(src: string): Promise<HTMLImageElement[]> {
  const bytes = await (await fetch(src)).arrayBuffer();
  const head = new DataView(bytes);
  const count = head.getUint32(0, true);
  let start = 4 + count * 4;
  const files = Array.from({ length: count }, (_, i) => {
    const from = start;
    start += head.getUint32(4 + i * 4, true);
    return new Blob([bytes.slice(from, start)], { type: "image/webp" });
  });
  return Promise.all(
    files.map(async (file) => {
      const src = URL.createObjectURL(file);
      return pictureOf(src).finally(() => URL.revokeObjectURL(src));
    }),
  );
}

export interface TurnProps {
  /** The wrist at rest, once with each watch. */
  rests: readonly string[];
  /** From each watch to the next. */
  turns: readonly string[];
  /** The first of the rests: it is there before anything can turn. */
  poster: ReactNode;
  /** Runs the wall into the bar above it. */
  melt: ReactNode;
  heading: string;
  hint: string;
  cta: string;
  href: string;
  rtl: boolean;
}

/**
 * A wrist that turns under the finger and comes back with another watch, in
 * another colour from the wall to the sleeve. A tap turns it once.
 */
export function Turn({ rests, turns, poster, melt, hint, ...words }: TurnProps) {
  const box = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLCanvasElement>(null);
  const wall = useRef<HTMLCanvasElement>(null);
  const stills = useRef<(HTMLImageElement | undefined)[]>([]);
  const films = useRef<(HTMLImageElement[] | undefined)[]>([]);
  const asked = useRef(new Set<number>());
  const at = useRef(0);
  const aim = useRef(0);
  const speed = useRef(0);
  const held = useRef<{ x: number; from: number; moved: number; speed: number; lastX: number; since: number }>(null);
  const shown = useRef<HTMLImageElement>(null);
  const dragged = useRef(false);
  const still = useStill();
  const [on, setOn] = useState(0);
  const [touched, setTouched] = useState(false);
  const count = rests.length;

  const paint = () => {
    const turn = Math.floor(at.current);
    const part = at.current - turn;
    const from = nth(turn, count);
    const step = Math.round(part * STEPS);
    const rest = stills.current[part < 0.5 ? from : nth(turn + 1, count)];
    // Until a turn has arrived, one watch simply takes the place of the other.
    const picture = step === 0 || step === STEPS ? rest : (films.current[from]?.[step - 1] ?? rest);
    if (!picture || picture === shown.current) return;
    shown.current = picture;
    const pen = screen.current?.getContext("2d");
    const side = wall.current?.getContext("2d");
    if (!pen || !side || !screen.current || !wall.current) return;
    pen.drawImage(picture, 0, 0, SCREEN.width, SCREEN.height);
    side.imageSmoothingQuality = "high";
    side.drawImage(picture, 0, 0, picture.naturalWidth * EDGE, picture.naturalHeight, 0, 0, wall.current.width, wall.current.height);
    screen.current.dataset.live = wall.current.dataset.live = "true";
  };

  const wake = useFrames(box, (ms) => {
    if (!held.current) {
      speed.current = (speed.current + (aim.current - at.current) * 0.000085 * ms) * Math.exp(-ms / 62);
      at.current += speed.current * ms;
      if (Math.abs(aim.current - at.current) < 0.004 && Math.abs(speed.current) < 0.0002) {
        at.current = aim.current;
        speed.current = 0;
      }
    }
    paint();
    setOn(nth(Math.round(at.current), count));
    return held.current !== null || at.current !== aim.current || speed.current !== 0;
  });

  /** Fetches what stands between a watch and the next, once. A turn that does
   *  not arrive leaves the change without it. */
  const fetchTurn = (turn: number) => {
    const from = nth(turn, count);
    const to = nth(turn + 1, count);
    if (asked.current.has(from)) return;
    asked.current.add(from);
    for (const i of [from, to]) {
      if (stills.current[i]) continue;
      pictureOf(rests[i] ?? "").then(
        (picture) => {
          stills.current[i] = picture;
          wake.current();
        },
        () => undefined,
      );
    }
    if (still) return;
    picturesIn(turns[from] ?? "").then(
      (pictures) => {
        films.current[from] = pictures;
        wake.current();
        // It moves a little by itself, so the shopper knows that it can.
        if (from === 0 && at.current === 0 && !held.current) speed.current = 0.0043;
      },
      () => undefined,
    );
  };

  // The first turn comes after the page itself, the others when asked for.
  const start = useRef(fetchTurn);
  useEffect(() => {
    start.current = fetchTurn;
  });
  useEffect(() => {
    const id = window.setTimeout(() => start.current(0), 700);
    return () => window.clearTimeout(id);
  }, []);

  const goTo = (turn: number) => {
    aim.current = turn;
    if (still) at.current = turn;
    fetchTurn(turn);
    wake.current();
  };

  const down = (event: PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragged.current = false;
    held.current = { x: event.clientX, from: at.current, moved: 0, speed: 0, lastX: event.clientX, since: event.timeStamp };
    const turn = Math.floor(at.current + 0.01);
    fetchTurn(turn);
    fetchTurn(turn - 1);
  };
  const move = (event: PointerEvent) => {
    const hold = held.current;
    if (!hold || !box.current) return;
    const reach = REACH / box.current.clientWidth;
    hold.moved = event.clientX - hold.x;
    if (Math.abs(hold.moved) < TAP && !dragged.current) return;
    dragged.current = true;
    setTouched(true);
    at.current = hold.from - hold.moved * reach;
    const ms = event.timeStamp - hold.since;
    if (ms > 0) hold.speed = hold.speed * 0.6 - ((event.clientX - hold.lastX) / ms) * reach * 0.4;
    hold.since = event.timeStamp;
    hold.lastX = event.clientX;
    wake.current();
  };
  const letGo = () => {
    const hold = held.current;
    if (!hold) return;
    held.current = null;
    if (!dragged.current) return;
    speed.current = hold.speed;
    goTo(Math.round(at.current + clamp(hold.speed * 260, -0.6, 0.6)));
  };

  return (
    <div className="bk-tw-room" data-on={on}>
      <canvas ref={wall} className="bk-tw-wall" width={1} height={16} aria-hidden="true" />
      <div ref={box} className="bk-tw-film">
        {poster}
        <canvas ref={screen} {...SCREEN} aria-hidden="true" />
      </div>
      {melt}
      <button
        type="button"
        className="bk-tw-touch"
        aria-label={hint}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onClick={() => {
          // The end of a drag clicks too.
          if (dragged.current) {
            dragged.current = false;
            return;
          }
          setTouched(true);
          buzz(8);
          goTo(Math.round(aim.current) + 1);
        }}
      />
      <HeroWords {...words}>
        <div className="bk-tw-under" data-touched={touched || undefined}>
          <DragHint>{hint}</DragHint>
          <span className="bk-tw-dots" aria-hidden="true">
            {rests.map((rest, i) => (
              <i key={rest} data-on={i === on || undefined} />
            ))}
          </span>
        </div>
      </HeroWords>
    </div>
  );
}
