// @vitest-environment jsdom
// Express deal poster clock: once mounted it counts down to the real end
// in days, hours, minutes and seconds, and when the end passes it calls
// `onEnd` once so the page can show today's plate again.

import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { DealPoster } from "./deal-poster";

const NOW = Date.UTC(2026, 11, 3, 21, 0, 0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function mount(endMs: number, onEnd: () => void) {
  return render(
    <DealPoster
      title="عرض نهاية السنة"
      endMs={endMs}
      clockLabel="العرض يخلص بعد"
      tag="لحد ٣١ كانون الأول"
      compareLabel="كان"
      price={24000}
      compareAt={42000}
      discountPct={43}
      qty={1}
      showSavings
      locale="ar"
      flash={false}
      plateRef={createRef<HTMLDivElement>()}
      onEnd={onEnd}
    />,
  );
}

function digits(container: HTMLElement): string[] {
  const timer = container.querySelector('[role="timer"]');
  return Array.from(timer?.querySelectorAll("span.tabular-nums") ?? []).map((n) => n.textContent ?? "");
}

describe("DealPoster clock", () => {
  it("counts days, hours, minutes and seconds to the end", () => {
    const end = NOW + ((27 * 24 + 23) * 3600 + 59 * 60 + 59) * 1000;
    const { container } = mount(end, () => {});
    expect(digits(container)).toEqual(["27", "23", "59", "59"]);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(digits(container)).toEqual(["27", "23", "59", "58"]);
  });

  it("calls onEnd once when the end passes", () => {
    const onEnd = vi.fn();
    const { container } = mount(NOW + 2000, onEnd);
    expect(onEnd).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(digits(container)).toEqual(["00", "00", "00", "00"]);
  });

  it("calls onEnd on mount for an end already past", () => {
    const onEnd = vi.fn();
    mount(NOW - 1000, onEnd);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
