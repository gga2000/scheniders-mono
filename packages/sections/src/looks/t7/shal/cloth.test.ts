import { describe, expect, it } from "vitest";
import { cloth } from "./cloth";

const FRAME = 1 / 60;
const after = (silk: ReturnType<typeof cloth>, seconds: number) => {
  let moving = true;
  for (let t = 0; t < seconds; t += FRAME) moving = silk.step(FRAME);
  return moving;
};

describe("silk under a finger", () => {
  it("lies still until it is touched", () => {
    const silk = cloth(360, 640);
    expect(silk.step(FRAME)).toBe(false);
    expect(silk.at(180, 320)).toEqual([0, 0]);
  });

  it("follows the finger, less the farther it lies, and never tears", () => {
    const silk = cloth(360, 640);
    silk.hold = { x: 180, y: 320, dx: 60, dy: 0, press: 1 };
    after(silk, 0.6);
    const [near] = silk.at(180, 320);
    const [side] = silk.at(260, 320);
    const [far] = silk.at(340, 620);
    expect(near).toBeGreaterThan(30);
    expect(near).toBeLessThan(75);
    expect(side).toBeLessThan(near);
    expect(Math.abs(far)).toBeLessThan(side);
    expect(silk.moved.every(Number.isFinite)).toBe(true);
  });

  it("lies flat again soon after it is let go, and stops drawing", () => {
    const silk = cloth(360, 640);
    silk.hold = { x: 180, y: 320, dx: 80, dy: 40, press: 1 };
    after(silk, 0.4);
    silk.hold = null;
    expect(after(silk, 4)).toBe(false);
    expect(silk.at(180, 320)).toEqual([0, 0]);
  });

  it("a slow phone's long frame does not blow it up", () => {
    const silk = cloth(1440, 900);
    silk.push(700, 450, 900, -900, 90);
    for (let n = 0; n < 12; n++) silk.step(0.5);
    expect(Math.max(...silk.moved)).toBeLessThan(400);
  });
});
