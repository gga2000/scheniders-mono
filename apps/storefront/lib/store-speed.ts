// How fast store pages are on shoppers' phones: what the page sends
// (components/speed-beacon.tsx) and what /api/speed counts.

export const SPEED_PAGES = ["home", "product", "cart", "checkout", "other"] as const;
export type SpeedPage = (typeof SPEED_PAGES)[number];

export function speedPageOf(pageId: string): SpeedPage {
  return SPEED_PAGES.find((page) => page === pageId) ?? "other";
}

/** Nothing slower is a real wait: the phone slept or the page sat in the background. */
export const SLOWEST_MS = 60_000;

/** The time step a wait is counted in, by its upper end: 100 ms steps up to
 *  5 s, 500 ms up to 10 s, then 5 s. */
export function speedStep(ms: number): number {
  const size = ms <= 5_000 ? 100 : ms <= 10_000 ? 500 : 5_000;
  return Math.max(size, Math.ceil(ms / size) * size);
}

export function phoneOf(userAgent: string): "android" | "ios" | "other" {
  if (/android/i.test(userAgent)) return "android";
  return /iphone|ipad|ipod/i.test(userAgent) ? "ios" : "other";
}
