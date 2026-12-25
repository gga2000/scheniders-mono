// @vitest-environment jsdom
// The van on an order's road (helpers/order-road): where it drives from and to,
// and when the stops on its way open.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { RoadVan, roadStop, roadStyle, useRoad } from "./helpers/order-road";

function Drive({ at }: { at: number }) {
  const road = useRoad(at);
  return (
    <p data-from={road.from} data-to={road.to}>
      <RoadVan road={road} rtl={false} />
    </p>
  );
}

const drive = (root: HTMLElement) => {
  const page = root.querySelector("p")!;
  return { from: page.dataset.from, to: page.dataset.to, van: page.querySelector("svg") !== null };
};

/** The share of the drive after which a stop opens. */
const opens = (from: number, to: number, stop: number) =>
  Number(/\* ([\d.]+)\)$/.exec((roadStop({ from, to }, stop).style as Record<string, string>)["--road-at"])![1]);

/** How far the van has come after a share of the drive's time, on the curve the styles use. */
const [x1, y1, x2, y2] = /x1: ([\d.]+), y1: ([\d.]+), x2: ([\d.]+), y2: ([\d.]+)/
  .exec(readFileSync(join(__dirname, "helpers/order-road.tsx"), "utf8"))!
  .slice(1)
  .map(Number);
function vanAt(time: number): number {
  const curve = (a: number, b: number, s: number) => 3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s ** 2 * b + s ** 3;
  let s = 0;
  while (curve(x1, x2, s) < time) s += 0.001;
  return curve(y1, y2, s);
}

afterEach(cleanup);

describe("an order's road", () => {
  it("is driven from the first stop when the page opens", () => {
    const { container } = render(<Drive at={2} />);
    expect(drive(container)).toEqual({ from: "0", to: "2", van: true });
  });

  it("has no van for an order that was only just placed", () => {
    const { container } = render(<Drive at={0} />);
    expect(drive(container).van).toBe(false);
  });

  it("goes on from the stop it was at when the order moves while the page is open", () => {
    const { container, rerender } = render(<Drive at={1} />);
    rerender(<Drive at={1} />);
    expect(drive(container)).toEqual({ from: "0", to: "1", van: true });
    rerender(<Drive at={3} />);
    expect(drive(container)).toEqual({ from: "1", to: "3", van: true });
  });

  it("does not drive backwards when the shop puts an order back a step", () => {
    const { container, rerender } = render(<Drive at={3} />);
    rerender(<Drive at={1} />);
    expect(drive(container)).toEqual({ from: "1", to: "1", van: false });
    rerender(<Drive at={2} />);
    expect(drive(container)).toEqual({ from: "1", to: "2", van: true });
  });

  it("opens only the stops of this drive, one after the other", () => {
    const road = { from: 1, to: 4 };
    expect([0, 1, 5].map((stop) => roadStop(road, stop))).toEqual([{}, {}, {}]);
    const shares = [2, 3, 4].map((stop) => opens(1, 4, stop));
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(shares[0]).toBeGreaterThan(0.2);
    expect(shares[2]).toBeLessThan(1);
  });

  it("opens a stop on the way once the van has cleared it", () => {
    for (const [to, stop] of [[2, 1], [3, 1], [3, 2], [4, 2]]) {
      const past = vanAt(opens(0, to, stop)) * to - stop;
      expect(past).toBeCloseTo(0.3, 1);
    }
  });

  it("says where the road is filled to, as a share of the whole road", () => {
    const style = roadStyle({ from: 1, to: 2 }, 4) as Record<string, unknown>;
    expect(style["--road-from"]).toBe(0.25);
    expect(style["--road-to"]).toBe(0.5);
  });
});
