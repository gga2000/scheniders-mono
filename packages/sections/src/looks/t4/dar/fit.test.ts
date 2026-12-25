import { describe, expect, it } from "vitest";
import { spaceLeft, standAt, startWall, wallHeight, WALL_MAX } from "./fit";

describe("room fit", () => {
  it("says how much wall is left, and by how much a piece is too wide", () => {
    expect(spaceLeft(320, [{ w: 180 }, { w: 82.5 }])).toBe(57.5);
    expect(spaceLeft(150, [{ w: 180 }])).toBe(-30);
  });
  it("spreads the pieces evenly along the wall", () => {
    expect(standAt(300, [{ w: 100 }, { w: 50 }])).toEqual([50, 200]);
  });
  it("starts from the corner when they do not fit", () => {
    expect(standAt(100, [{ w: 80 }, { w: 60 }])).toEqual([0, 80]);
  });
  it("draws the wall taller only for a taller piece", () => {
    expect(wallHeight([])).toBe(230);
    expect(wallHeight([{ h: 74 }, { h: 240 }])).toBe(260);
  });
  it("opens on a wall the pieces fit, inside the slider", () => {
    expect(startWall([{ w: 200 }])).toBe(290);
    expect(startWall([{ w: 82 }])).toBe(220);
    expect(startWall([{ w: 900 }])).toBe(WALL_MAX);
  });
});
