// One night in the desert, measured in scroll: 0 is the sunset, 1 the fire,
// 2 the stars and 3 the morning. What shows anywhere between two of them is
// worked out here.

export const HOURS = ["sunset", "night", "stars", "morning"] as const;
export type Hour = (typeof HOURS)[number];

export const LAST = HOURS.length - 1;

/** Each hour on the clock, in minutes from the first day's midnight, and the
 *  sand at the foot of its photo. */
const CAMP: readonly { clock: number; sand: readonly [number, number, number] }[] = [
  { clock: 17 * 60 + 40, sand: [126, 62, 42] },
  { clock: 20 * 60 + 30, sand: [39, 29, 50] },
  { clock: 25 * 60, sand: [23, 26, 43] },
  { clock: 30 * 60 + 30, sand: [198, 133, 95] },
];

/** 0 before `from`, 1 after `to`, and a soft way between. */
function ramp(x: number, from: number, to: number): number {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
}

/** How much of an hour's photo lies over the ones before it. */
export const photoAt = (hour: number, at: number) => (hour === 0 ? 1 : ramp(at, hour - 0.8, hour - 0.3));

/** How much a thing is there that stands from one hour to another: it leaves
 *  before the next one comes, so two never lie on each other. */
export const thereAt = (from: number, to: number, at: number) =>
  (from === 0 ? 1 : ramp(at, from - 0.42, from - 0.14)) * (to === LAST ? 1 : 1 - ramp(at, to + 0.16, to + 0.42));

/** One thing for each hour, or none: the next hours without their own keep
 *  the one before them, so a small shop's product stays the night. */
export function stays<T>(things: readonly (T | null)[]): { thing: T; from: number; to: number }[] {
  const out: { thing: T; from: number; to: number }[] = [];
  things.forEach((thing, hour) => {
    const before = out.at(-1);
    if (thing) out.push({ thing, from: hour, to: hour });
    else if (before) before.to = hour;
  });
  return out;
}

/** The two hours around this point, and how far it is from one to the other. */
function around(at: number) {
  const i = Math.min(Math.max(Math.floor(at), 0), LAST - 1);
  const from = CAMP[i] ?? CAMP[0];
  const to = CAMP[i + 1] ?? from;
  if (!from || !to) throw new Error("the camp has no hours");
  return { from, to, part: at - i };
}

/** The clock stands a while at each hour and runs between them. */
export function clockAt(at: number): string {
  const { from, to, part } = around(at);
  const minutes = Math.round(from.clock + (to.clock - from.clock) * ramp(part, 0.1, 0.9));
  return `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, "0")}`;
}

/** The sand follows the photo that is coming in. */
export function sandAt(at: number): string {
  const { from, to, part } = around(at);
  const mix = ramp(part, 0.2, 0.7);
  return `rgb(${from.sand.map((c, i) => Math.round(c + ((to.sand[i] ?? c) - c) * mix)).join(" ")})`;
}
