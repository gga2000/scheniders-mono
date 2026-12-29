"use client";

// The kitchen of Enamel's opening. Its photo is drawn on the server with the
// fridge shut. The door on its way open is 24 photos in one picture, and the
// one that shows follows the finger; a tap takes it all the way. What hangs on
// the door turns with it, and a tap on that opens the product. When the fridge
// stands open the sign on the wall turns round to its second line.

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { buzz, ease, useFrames, useStill } from "../../t5/press";
import { onDoor } from "./door";

/** Where the handle is at every step of the door, in parts of the photo's width. */
const HANDLE = [0.5226, 0.4951, 0.4749, 0.4522, 0.4276, 0.403, 0.3765, 0.3589, 0.3299, 0.3097, 0.2895, 0.2706, 0.2517, 0.2246, 0.2082, 0.1836, 0.1697, 0.1489, 0.1307, 0.1136, 0.0985, 0.0878, 0.0796, 0.0626];
const LAST = HANDLE.length - 1;
/** The wall beside the fridge is another one on the wide photo, so there the
 *  steps are cut along what stands before it: the fridge's side, and the door's
 *  own edge and handle once they stand out past that. Parts of a step's width. */
const SIDE = 0.36;
const DOOR_EDGE = [0.34, 0.316, 0.275, 0.239, 0.214, 0.18, 0.155, 0.125, 0.114];
const PAST_SIDE = HANDLE.length - DOOR_EDGE.length;
/** One step in the picture, and how many lie in a row. */
const STEP = { width: 360, height: 643, inRow: 6 };

/** Let go past this part of the way, the door goes on by itself. */
const ENOUGH = 0.35;
/** From here on it counts as open: the sharp photo takes over from the steps. */
const OPEN = 0.94;
/** A finger that strayed less than this, in pixels, only tapped. */
const TAP = 6;

interface Move {
  to: number;
  time: number;
}
/** Once it can move, the door opens a little and shuts: it shows by itself that it does. */
const PEEK: readonly Move[] = [
  { to: 0.2, time: 700 },
  { to: 0, time: 800 },
];

/** A mouse over the shut door: it comes off its seal. */
const AJAR = 0.09;

/** How far the door is, 0 to 1, with its handle at `x`. */
function doorAt(x: number): number {
  const next = HANDLE.findIndex((at) => at <= x);
  if (next === 0) return 0;
  if (next < 0) return 1;
  const [before, after] = [HANDLE[next - 1], HANDLE[next]];
  return (next - 1 + (before - x) / (before - after)) / LAST;
}
const handleAt = (at: number): number => HANDLE[Math.round(at * LAST)];

export interface KitchenProps {
  /** The kitchen, the fridge shut. */
  photo: ReactNode;
  /** The door's steps, and the fridge wide open. */
  steps: string;
  inside: string;
  words: { open: string; shut: string };
  /** What hangs on the door. */
  prints: ReactNode;
  /** What hangs on the wall. */
  children: ReactNode;
}

export function Kitchen({ photo, steps, inside, words, prints, children }: KitchenProps) {
  const box = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLUListElement>(null);
  const film = useRef<HTMLImageElement | null>(null);
  const door = useRef({ at: 0, from: 0, passed: 0, moves: [] as Move[], held: false, strayed: false, start: 0, grab: 0 });
  const [wanted, setWanted] = useState(false);
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);
  const still = useStill();

  const paint = (at: number) => {
    const pen = sheet.current?.getContext("2d");
    if (!sheet.current || !pen || !film.current) return;
    door.current.at = at;
    const { width, height, inRow } = STEP;
    const step = Math.round(at * LAST);
    pen.drawImage(film.current, (step % inRow) * width, Math.floor(step / inRow) * height, width, height, 0, 0, width, height);
    // The shut door is the kitchen's own photo, which is sharper.
    sheet.current.style.opacity = String(Math.min(1, at * LAST));
    if (front.current) Object.assign(front.current.style, onDoor(step));
    const past = step >= PAST_SIDE;
    box.current?.style.setProperty("--edge", `${(past ? DOOR_EDGE[step - PAST_SIDE] : SIDE) * 100}%`);
    box.current?.style.setProperty("--bar", past ? `${1 + Math.max(0, 22 - step) * 0.07}%` : "0%");
    setOpen(at >= OPEN);
  };

  const wake = useFrames(box, (elapsed) => {
    const d = door.current;
    const move = d.moves[0];
    if (!move || d.held || !film.current) return false;
    d.passed += elapsed;
    const part = still ? 1 : d.passed / move.time;
    paint(d.from + (move.to - d.from) * ease(part));
    if (part < 1) return true;
    d.moves = d.moves.slice(1);
    d.from = d.at;
    d.passed = 0;
    if (move.to === 0 && d.moves.length === 0) buzz(14);
    return d.moves.length > 0;
  });
  const go = (moves: readonly Move[]) => {
    const d = door.current;
    d.moves = [...moves];
    d.from = d.at;
    d.passed = 0;
    wake.current();
  };
  const swing = (to: number) => {
    buzz(9);
    go([{ to, time: 250 + 800 * Math.abs(to - door.current.at) }]);
  };

  // The door's photos come after the page itself, or with the first touch.
  useEffect(() => {
    const want = () => setWanted(true);
    if (document.readyState === "complete") {
      const soon = setTimeout(want, 500);
      return () => clearTimeout(soon);
    }
    window.addEventListener("load", want, { once: true });
    return () => window.removeEventListener("load", want);
  }, []);
  useEffect(() => {
    if (!wanted) return;
    const picture = new Image();
    picture.onload = () => {
      film.current = picture;
      const d = door.current;
      if (d.moves.length === 0 && !d.held && !still) d.moves = [...PEEK];
      wake.current();
    };
    picture.src = steps;
    return () => {
      picture.onload = null;
    };
  }, [wanted, steps, still, wake]);

  const wide = () => sheet.current?.parentElement?.offsetWidth ?? 1;
  const take = (e: PointerEvent<HTMLElement>) => {
    if (e.button > 0) return;
    const d = door.current;
    Object.assign(d, { held: true, strayed: false, start: e.clientX, grab: e.clientX - handleAt(d.at) * wide() });
    setWanted(true);
  };
  const pull = (e: PointerEvent<HTMLElement>) => {
    const d = door.current;
    if (!d.held || (!d.strayed && Math.abs(e.clientX - d.start) < TAP)) return;
    if (!d.strayed) {
      buzz(9);
      // Not before: a tap on a print has to stay the link's own.
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    d.strayed = true;
    setTouched(true);
    paint(doorAt((e.clientX - d.grab) / wide()));
  };
  const letGo = () => {
    const d = door.current;
    if (!d.held) return;
    d.held = false;
    if (d.strayed) swing(d.at > (open ? 1 - ENOUGH : ENOUGH) ? 1 : 0);
  };
  const near = (to: number) => (e: PointerEvent) => {
    const d = door.current;
    if (e.pointerType !== "mouse" || d.held || d.at > AJAR || d.moves.some((move) => move.to === 1)) return;
    go([{ to, time: 260 }]);
  };
  // A mouse that pulled the door clicks when it lets go; the Enter key never pulled.
  const drop = (e: MouseEvent) => {
    if (!door.current.strayed || e.detail === 0) return;
    e.preventDefault();
    e.stopPropagation();
  };
  // On the door itself, its handle or its tag. A print is a link of its own.
  const press = (e: MouseEvent) => {
    if (e.target instanceof Element && e.target.closest("a")) return;
    setTouched(true);
    setWanted(true);
    swing(door.current.at > 0.5 ? 0 : 1);
  };

  return (
    <div ref={box} className="contents" data-open={open || undefined}>
      <div className="en-photo">
        {photo}
        <div className="en-fridge">
          <canvas ref={sheet} width={STEP.width} height={STEP.height} className="en-way" />
          {wanted && <img src={inside} alt="" decoding="async" className="en-way en-full" />}
          <div className="en-reach" onPointerDown={take} onPointerMove={pull} onPointerUp={letGo} onPointerCancel={letGo} onClickCapture={drop} onClick={press}>
            <button type="button" aria-label={open ? words.shut : words.open} className="en-pull" onPointerEnter={near(AJAR)} onPointerLeave={near(0)} />
            {prints && (
              <div className="en-plane">
                <ul ref={front} className="en-front" style={onDoor(0)}>
                  {prints}
                </ul>
              </div>
            )}
            <span aria-hidden="true" data-gone={touched || undefined} className="en-tag">
              {words.open}
            </span>
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}
