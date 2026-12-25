"use client";

import { useLayoutEffect, useRef } from "react";
import { MOTION, springEasing } from "./motion";

const groupThousands = (n: number) => Math.round(n).toLocaleString("en-US");

interface RollingNumberProps {
  value: number;
  /** How the number reads, words and unit included. Latin digits. */
  format?: (n: number) => string;
  /** Rolls from this number when it first appears. Left out, the first number simply stands there. */
  from?: number;
  /** Seconds until the last digit has settled. */
  duration?: number;
  className?: string;
}

/**
 * A number whose digits roll to their new value, each on its own wheel: the
 * ones travel furthest and settle last, the thousands barely move. Up when the
 * number grew, down when it fell.
 *
 * At rest it is plain text. The wheels lie over it only while they turn, so
 * nothing re-renders, the text can always be read and copied, and a change that
 * comes while they still turn carries on from where they are.
 */
export function RollingNumber({ value, format = groupThousands, from, duration = MOTION.roll, className }: RollingNumberProps) {
  const { before, digits, after } = splitNumber(format(value));
  const firstDigits = from === undefined ? null : splitNumber(format(from)).digits;
  const box = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const seen = useRef<{ value: number; digits: string } | null>(null);
  const roll = useRef<Roll | null>(null);

  useLayoutEffect(() => {
    const last = seen.current ?? (from === undefined || firstDigits === null ? null : { value: from, digits: firstDigits });
    seen.current = { value, digits };
    if (!box.current || !text.current || !last || last.digits === digits) return;
    const standing = roll.current?.stop();
    roll.current = startRoll(box.current, text.current, { from: last.digits, to: digits, up: value >= last.value, standing, duration });
  }, [digits, value, from, firstDigits, duration]);

  useLayoutEffect(
    () => () => {
      roll.current?.stop();
      // A strict-mode or hidden-tab remount starts again from the first number.
      roll.current = null;
      seen.current = null;
    },
    [],
  );

  return (
    <span className={className}>
      {before}
      <span ref={box} style={{ position: "relative", display: "inline-block", whiteSpace: "nowrap" }}>
        <span ref={text} style={{ transition: "none" }}>
          {digits}
        </span>
      </span>
      {after}
    </span>
  );
}

/** "1,284 د.ع" is the number "1,284" with the words around it. */
export function splitNumber(text: string): { before: string; digits: string; after: string } {
  const found = /\d(?:[\d.,]*\d)?/.exec(text);
  if (!found) return { before: "", digits: text, after: "" };
  return { before: text.slice(0, found.index), digits: found[0], after: text.slice(found.index + found[0].length) };
}

const isDigit = (char: string) => char >= "0" && char <= "9";
/** The digits by place, ones first. */
const placesOf = (digits: string) => [...digits].filter(isDigit).reverse().map(Number);
const digitAt = (turned: number) => ((turned % 10) + 10) % 10;

/** Past this a wheel is only a blur, and one more turn says nothing new. */
const LONG_WAY = 4;
/** A wheel that stands this close to its digit settles onto it, also backwards: the spring runs over its mark, and the browser rounds. */
const HAIR = 0.3;

/**
 * Where each wheel starts and ends, in digits turned, ones first. A real
 * counter's ones wheel turns once per unit; here a wheel that would pass more
 * than ten digits makes one full extra turn at most.
 * `standing` is where the wheels are now when a roll is cut short by the next.
 */
export function wheelTurns(from: string, to: string, up: boolean, standing: number[] = placesOf(from)): { start: number; end: number; isNew: boolean }[] {
  const was = Number(from.replace(/\D/g, ""));
  const will = Number(to.replace(/\D/g, ""));
  return placesOf(to).map((digit, place) => {
    const start = standing[place] ?? 0;
    const forward = digitAt(digit - start);
    const near = forward < (up ? 10 - HAIR : HAIR) ? forward : forward - 10;
    const unit = 10 ** place;
    const passed = Math.abs(Math.floor(will / unit) - Math.floor(was / unit));
    const extra = passed > 10 && Math.abs(near) <= LONG_WAY + place ? 10 : 0;
    return { start, end: start + near + (up ? extra : -extra), isNew: place >= standing.length };
  });
}

interface Roll {
  /** Ends the roll and says where each wheel stood, ones first. */
  stop: () => number[];
}

interface RollOptions {
  from: string;
  to: string;
  up: boolean;
  standing?: number[];
  duration: number;
}

const SOFT_EDGE = "linear-gradient(transparent, #000 26%, #000 74%, transparent)";

/** Lays the wheels over the text, turns them, and takes them away again. */
function startRoll(box: HTMLElement, text: HTMLElement, { from, to, up, standing, duration }: RollOptions): Roll | null {
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;
  const { height } = box.getBoundingClientRect();
  if (still || height === 0 || typeof box.animate !== "function") return null;

  const turns = wheelTurns(from, to, up, standing);
  const topPlace = turns.length - 1;
  const ms = duration * 1000;
  const easing = springEasing();

  const face = document.createElement("span");
  face.setAttribute("aria-hidden", "true");
  // A little taller than the text and soft at both ends, so a digit fades in and out instead of being cut.
  Object.assign(face.style, {
    position: "absolute",
    inset: "-0.2em -0.15em",
    padding: "0.2em 0.15em",
    display: "flex",
    direction: "ltr",
    pointerEvents: "none",
    whiteSpace: "pre",
    maskImage: SOFT_EDGE,
    webkitMaskImage: SOFT_EDGE,
  });

  const running: Animation[] = [];
  const wheels: { strip: HTMLElement; low: number }[] = [];
  let place = turns.length;
  for (const char of to) {
    const cell = document.createElement("span");
    Object.assign(cell.style, { position: "relative", transition: "none" });
    face.append(cell);
    // The character that ends here gives the cell its width, so the wheels stand exactly on the text.
    const last = document.createElement("span");
    last.textContent = char;
    cell.append(last);
    if (!isDigit(char)) {
      if (place > placesOf(from).length) running.push(cell.animate({ opacity: [0, 1] }, { duration: ms * 0.35, fill: "backwards" }));
      continue;
    }
    place -= 1;
    Object.assign(last.style, { opacity: "0", transition: "none" });
    const { start, end, isNew } = turns[place];
    // One digit past both ends: the spring runs a little over its mark.
    const low = Math.floor(Math.min(start, end)) - 1;
    const strip = document.createElement("span");
    strip.textContent = Array.from({ length: Math.ceil(Math.max(start, end)) + 2 - low }, (_, i) => digitAt(low + i)).join("\n");
    Object.assign(strip.style, { position: "absolute", inset: "0 0 auto", textAlign: "center", lineHeight: `${height}px`, transition: "none" });
    cell.append(strip);
    const at = (turned: number) => `translateY(${(low - turned) * height}px)`;
    const settle = ms * (topPlace === 0 ? 1 : 1 - 0.4 * (place / topPlace));
    running.push(strip.animate({ transform: [at(start), at(end)] }, { duration: settle, easing, fill: "both" }));
    if (isNew) running.push(cell.animate({ opacity: [0, 1] }, { duration: ms * 0.3, fill: "backwards" }));
    wheels[place] = { strip, low };
  }

  text.style.opacity = "0";
  box.append(face);

  const clear = () => {
    for (const animation of running) animation.cancel();
    face.remove();
    text.style.opacity = "";
  };
  // Cancelling a roll rejects `finished`: the roll that cut it short has already cleared it.
  void Promise.all(running.map((animation) => animation.finished)).then(clear, () => undefined);

  return {
    stop: () => {
      const stood = wheels.map(({ strip, low }, at) => {
        if (!strip.isConnected) return turns[at].end;
        return low - new DOMMatrixReadOnly(getComputedStyle(strip).transform).m42 / height;
      });
      clear();
      return stood;
    },
  };
}
