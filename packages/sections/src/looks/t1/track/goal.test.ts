// The goal's net, the way of its ball and the places in it: pure numbers, so
// what a picture cannot show on every screen is held here.

import { describe, expect, it } from "vitest";
import { flightOf } from "./flight";
import { makeNet, moveNet } from "./net";
import { BOARD, HOLDS, holdOf, MOST, places, sizesAt } from "./spots";

describe("the net", () => {
  const shot = () => {
    const net = makeNet(360, 420, 44);
    const tied = net.knots.filter((k) => k.tied).map(({ x, y, z }) => ({ x, y, z }));
    let most = 0;
    for (let i = 0; i < 40; i++) {
      moveNet(net, { x: 180, y: 200, z: 90, r: 30 });
      most = Math.max(most, ...net.knots.map((k) => k.z));
    }
    return { net, tied, most };
  };

  it("gives way where the ball meets it, and hangs as before once it is let go", () => {
    const { net, most } = shot();
    const middle = net.knots.reduce((a, b) => (Math.hypot(a.rx - 180, a.ry - 200) < Math.hypot(b.rx - 180, b.ry - 200) ? a : b));
    expect(most).toBeGreaterThan(90);
    expect(middle.z).toBeGreaterThan(middle.rz + 20);
    let moves = Infinity;
    for (let i = 0; i < 120 * 6; i++) moves = moveNet(net);
    expect(moves).toBeLessThan(0.01);
    expect(Math.hypot(middle.x - middle.rx, middle.y - middle.ry, middle.z - middle.rz)).toBeLessThan(1);
  });

  it("stays tied to its frame", () => {
    const { net, tied } = shot();
    expect(net.knots.filter((k) => k.tied).map(({ x, y, z }) => ({ x, y, z }))).toEqual(tied);
  });

  it("is a net in the smallest and in the largest goal", () => {
    for (const [wide, high, cell] of [[250, 200, 30], [2300, 1100, 90]]) {
      const net = makeNet(wide, high, cell);
      moveNet(net, { x: 0, y: 0, z: 400, r: 200 });
      expect(net.cords.length).toBeGreaterThan(net.knots.length / 2);
      expect(net.knots.every((k) => Number.isFinite(k.x + k.y + k.z))).toBe(true);
    }
  });
});

describe("the ball's way", () => {
  const home = { x: 195, y: 640 };
  const kick = (to: { x: number; y: number }, force = 0.5, from = { ...home, size: 1 }) => flightOf({ from, to, home, r: 40, foot: 560, give: 70, force });

  it("begins where it is kicked, meets what it was sent at and ends at home", () => {
    for (const to of [{ x: 60, y: 90 }, { x: 330, y: 480 }, { x: 195, y: 300 }]) {
      const way = kick(to);
      expect(way.at(0)).toMatchObject({ x: 195, y: 640, size: 1 });
      expect(way.at(way.meets)).toMatchObject(to);
      const last = way.at(way.ends);
      expect(last.x).toBeCloseTo(home.x, 5);
      expect(last.y).toBeCloseTo(home.y, 5);
      expect(last.size).toBeCloseTo(1, 5);
      expect(Number.isInteger(Math.round(last.turn * 1e6) / 1e6)).toBe(true);
    }
  });

  it("never falls through the ground behind the line", () => {
    const way = kick({ x: 90, y: 120 });
    for (let ms = way.drops; ms < way.ends; ms += 8) expect(way.at(ms).y).toBeLessThanOrEqual(home.y + 0.01);
  });

  it("does not jump from one part of its way to the next", () => {
    const way = kick({ x: 90, y: 120 }, 1);
    for (let ms = 4; ms <= way.ends; ms += 4) {
      const [a, b] = [way.at(ms - 4), way.at(ms)];
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(24);
      expect(Math.abs(a.size - b.size)).toBeLessThan(0.05);
    }
  });

  it("flies faster when it is kicked harder", () => {
    expect(kick({ x: 90, y: 120 }, 1).meets).toBeLessThan(kick({ x: 90, y: 120 }, 0).meets);
  });
});

describe("the places in the goal", () => {
  it("holds one to four pieces, all inside the frame and none over another", () => {
    for (const layout of ["phone", "wide", "beside"] as const) {
      const boxes = [...places(layout).matchAll(/shot="(\d)"\][^{]+\{top:([\d.]+)%;inset-inline-start:([\d.]+)%;width:([\d.]+)%;height:([\d.]+)%/g)].map((m) => m.slice(1).map(Number));
      for (let n = 1; n <= MOST; n++) {
        const goal = boxes.filter(([of]) => of === n).map(([, top, start, wide, high]) => ({ top, start, end: start + wide, foot: top + high }));
        expect(goal).toHaveLength(n);
        for (const [i, a] of goal.entries()) {
          expect(Math.min(a.top, a.start, 100 - a.end, 100 - a.foot)).toBeGreaterThanOrEqual(0);
          for (const b of goal.slice(i + 1)) expect(a.end <= b.start || b.end <= a.start || a.foot <= b.top || b.foot <= a.top).toBe(true);
        }
      }
    }
  });

  it("are the same for what hangs on another page", () => {
    const ordered = places("phone", (of, piece) => `[data-thanks-pieces="${of}"]>:nth-child(${piece})`);
    expect(ordered.match(/data-thanks-pieces/g)).toHaveLength(1 + 2 + 3 + 4);
    expect(ordered.match(/\{[^}]+\}/g)).toEqual(places("phone").match(/\{[^}]+\}/g));
  });

  it("knows the look's own cut-out photos; a shop's photo hangs on a board", () => {
    expect(holdOf("https://x.co/example-products/looks/t1_track/p3.webp")).toBe("p3");
    expect(holdOf("/uploads/p3.webp")).toBeUndefined();
    for (const { ties } of [BOARD, ...Object.values(HOLDS)]) expect(ties.flat().every((n) => n >= 0 && n <= 1)).toBe(true);
  });

  it("asks for a photo as wide as the piece is when it is chosen", () => {
    expect(sizesAt(0, 1)).toMatch(/36vw,83vw$/);
    expect(sizesAt(3, 4)).toMatch(/22vw,51vw$/);
  });
});
