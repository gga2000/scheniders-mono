// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { lineCarriesClips, measuredMbps } from "./clip-connection";

const load = (transferSize: number, responseStart: number, responseEnd: number) => ({ transferSize, responseStart, responseEnd });

describe("measuredMbps", () => {
  it("counts the time files arrived together once", () => {
    // 200 KB in 200 ms, two files side by side: 8 Mbit/s.
    expect(measuredMbps([load(100_000, 0.1, 200.1), load(100_000, 0.1, 200.1)])).toBeCloseTo(8);
  });

  it("does not guess from a page that came out of the phone's cache", () => {
    expect(measuredMbps([load(0, 1, 5), load(300, 10, 20)])).toBeNull();
  });
});

describe("lineCarriesClips", () => {
  const on = (connection: object | undefined, entries: object[] = []) => {
    Object.defineProperty(navigator, "connection", { value: connection, configurable: true });
    vi.spyOn(performance, "getEntriesByType").mockReturnValue(entries as PerformanceEntry[]);
    return lineCarriesClips();
  };
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, "connection");
  });

  it("plays on a good line, with or without Chrome's hints", () => {
    expect(on({ effectiveType: "4g", downlink: 8, saveData: false })).toBe(true);
    expect(on(undefined)).toBe(true);
    // Chrome before it measured anything.
    expect(on({ effectiveType: "4g", downlink: 1.45 })).toBe(true);
    // The page itself came fast: 500 KB in 200 ms.
    expect(on({ effectiveType: "4g", downlink: 1.2 }, [load(500_000, 100, 300)])).toBe(true);
  });

  it("stays on photos with data saver, on 3G, or on a thin 4G line", () => {
    expect(on({ effectiveType: "4g", downlink: 8, saveData: true })).toBe(false);
    expect(on({ effectiveType: "3g", downlink: 1.4 })).toBe(false);
    expect(on({ effectiveType: "4g", downlink: 0.9 })).toBe(false);
  });

  it("stays on photos when the page itself arrived slowly (iPhones give no hint)", () => {
    // 200 KB in 4 seconds: 0.4 Mbit/s.
    expect(on(undefined, [load(200_000, 100, 4100)])).toBe(false);
  });
});
