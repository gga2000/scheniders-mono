// May clips start by themselves on this phone's line? The photo is always
// there, so any doubt means no.

/** Chrome's network hints; iPhones have none. */
interface Connection {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

declare global {
  interface Navigator {
    connection?: Connection;
  }
}

/** A clip is about 1 MB for 8 seconds; below this it would stall. In Mbit/s. */
const MIN_MBPS = 1.6;
/** Chrome says about 1.45 (1.6, blurred by 10%) for a 4G line it has not measured
 *  yet; only a hint under that means it saw a slow one. */
const HINT_MIN_MBPS = 1.4;
/** Smaller downloads say more about the wait than about the speed. */
const MIN_SAMPLE_BYTES = 60_000;

/**
 * The page's own download speed in Mbit/s, from the files it already fetched:
 * all bytes over the time at least one was arriving. Null when too little came
 * over the network to tell (a page opened from the phone's cache).
 */
export function measuredMbps(entries: readonly Pick<PerformanceResourceTiming, "transferSize" | "responseStart" | "responseEnd">[]): number | null {
  const loads = entries.filter((e) => e.transferSize > 0 && e.responseStart > 0).sort((a, b) => a.responseStart - b.responseStart);
  let bytes = 0;
  let busyMs = 0;
  let until = 0;
  for (const e of loads) {
    bytes += e.transferSize;
    busyMs += Math.max(0, e.responseEnd - Math.max(e.responseStart, until));
    until = Math.max(until, e.responseEnd);
  }
  if (bytes < MIN_SAMPLE_BYTES || busyMs <= 0) return null;
  return (bytes * 8) / (busyMs * 1000);
}

export function lineCarriesClips(): boolean {
  const line = navigator.connection;
  if (line?.saveData) return false;
  if (line?.effectiveType && line.effectiveType !== "4g") return false;
  // What this page really got says more than Chrome's hint.
  const measured = measuredMbps(performance.getEntriesByType("resource") as PerformanceResourceTiming[]);
  if (measured !== null) return measured >= MIN_MBPS;
  return !line?.downlink || line.downlink >= HINT_MIN_MBPS;
}
