// The way of the ball: from its spot into the net, down to the ground behind
// the line, and back. Pure: where it is so many milliseconds after the kick, so
// a shot looks the same on a slow phone and on a fast one.

import { shrunk } from "./net";

/** A ball at the net, next to the same ball on its spot. */
export const FAR = 0.5;
/** How long the net holds it, and how long it rolls back (ms). */
const HELD = 330;
const ROLLS = 620;
/** Free fall, in px a ms, a ms; what a bounce gives back, and the slowest one. */
const FALLS = 0.0034;
const BOUNCE = 0.46;
const SLOWEST = 0.13;
const BOUNCES = 3;
/** Turns of the ball, in pictures of its strip: going away and coming back. */
const AWAY = -16;
const HOME = 22;

export interface Kick {
  /** The ball as it is kicked. */
  from: { x: number; y: number; size: number };
  /** Where it meets the net. */
  to: { x: number; y: number };
  /** Where it lies when nobody plays. */
  home: { x: number; y: number };
  /** Its radius there. */
  r: number;
  /** The foot of the net. */
  foot: number;
  /** How far the net gives way. */
  give: number;
  /** From 0, a touch, to 1. */
  force: number;
}

export interface Ball {
  x: number;
  y: number;
  size: number;
  turn: number;
  /** How far behind the goal's mouth it pushes the net; only while it does. */
  deep?: number;
  shadow: { x: number; y: number; size: number; dark: number };
}

export interface Flight {
  /** When it meets the net, when the net lets it go, and when it lies still. */
  meets: number;
  drops: number;
  ends: number;
  at: (ms: number) => Ball;
}

interface Hop {
  at: number;
  y: number;
  speed: number;
}

/** Its fall to the ground and the bounces after it. */
function hops(y: number, ground: number): Hop[] {
  const all: Hop[] = [{ at: 0, y, speed: 0.06 }];
  for (;;) {
    const { at, y: from, speed } = all[all.length - 1];
    const down = Math.max(0, ground - from);
    const lands = at + (-speed + Math.sqrt(speed * speed + 2 * FALLS * down)) / FALLS;
    const back = -(speed + FALLS * (lands - at)) * BOUNCE;
    all.push({ at: lands, y: ground, speed: back });
    if (-back < SLOWEST || all.length > BOUNCES) return all;
  }
}

export function flightOf({ from, to, home, r, foot, give, force }: Kick): Flight {
  const meets = 420 - 110 * Math.min(1, force);
  const drops = meets + HELD;
  const ground = foot + 6 - r * FAR;
  const way = { x: to.x - from.x, y: to.y - from.y };
  const bend = way.x * -0.72;
  const lift = Math.max(24, -way.y * 0.16) * 2.4;

  const flies = (u: number): Ball => {
    const size = from.size + (FAR - from.size) * (1 - (1 - u) ** 1.45);
    const arc = u * (1 - u);
    const x = from.x + way.x * u + bend * arc;
    const under = home.y + r * 0.86;
    return {
      x,
      y: from.y + way.y * (1 - (1 - u) ** 1.25) - lift * arc,
      size,
      turn: AWAY * u,
      shadow: { x: x + r * (0.5 + u), y: under + (foot + 4 - under) * u, size, dark: (1 - u) * 0.34 + 0.1 },
    };
  };
  const held = (ms: number): Ball => {
    const deep = Math.max(0, give * (1 - Math.exp(-ms / 40)) - Math.max(0, ms - 160) * 0.18);
    const sinks = Math.max(0, ms - 140);
    return { x: to.x, y: to.y + sinks * sinks * 0.0003, size: FAR * shrunk(deep * 2.2), turn: AWAY, deep, shadow: { x: to.x + r * 0.4, y: foot + 6, size: FAR, dark: 0.16 } };
  };

  const last = held(HELD);
  const fall = hops(Math.min(last.y, ground), ground);
  const rolls = drops + fall[fall.length - 1].at;
  const falls = (ms: number): Ball => {
    const hop = fall.findLast((h) => h.at <= ms) ?? fall[0];
    const t = ms - hop.at;
    const y = Math.min(ground, hop.y + hop.speed * t + (FALLS * t * t) / 2);
    const x = home.x + (last.x - home.x) * Math.exp(-ms / 1400);
    return {
      x,
      y,
      size: FAR + (last.size - FAR) * Math.exp(-ms / 75),
      turn: AWAY + ms * 0.006,
      shadow: { x: x + r * 0.3, y: foot + 8, size: FAR, dark: 0.3 - Math.min(0.2, (ground - y) / 600) },
    };
  };

  const down = falls(rolls - drops);
  const back = (u: number): Ball => {
    const e = 1 - (1 - u) ** 2.2;
    const x = down.x + (home.x - down.x) * e;
    const y = down.y + (home.y - down.y) * e;
    const size = FAR + (1 - FAR) * e;
    return { x, y, size, turn: Math.round(down.turn) + HOME * e, shadow: resting(x, y, r, size) };
  };

  return {
    meets,
    drops,
    ends: rolls + ROLLS,
    at: (ms) => {
      if (ms < meets) return flies(Math.max(0, ms) / meets);
      if (ms < drops) return held(ms - meets);
      return ms < rolls ? falls(ms - drops) : back(Math.min(1, (ms - rolls) / ROLLS));
    },
  };
}

/** The shadow of a ball that lies or rolls on the ground before the goal. */
export const resting = (x: number, y: number, r: number, size = 1): Ball["shadow"] => ({ x: x + r * 0.36 * size, y: y + r * 0.86 * size, size, dark: 0.42 });
