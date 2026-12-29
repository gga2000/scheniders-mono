import { describe, expect, it } from "vitest";
import { around, atRest, CLOSEST, held, heldSize, underMouse, WHOLE, type Point, type Room, type View } from "./photo-view";

/** A square photo as wide as a phone. */
const phone: Room = { width: 400, height: 800, photoWidth: 400, photoHeight: 400 };

/** Where a spot of the photo, told from its own top left corner, lies on the screen. */
const onScreen = ({ x, y, k }: View, spot: Point, room = phone) => ({
  x: (room.width - room.photoWidth) / 2 + x + spot.x * k,
  y: (room.height - room.photoHeight) / 2 + y + spot.y * k,
});

describe("around", () => {
  it("keeps what lies under the finger under it", () => {
    // The finger is at 100, 300 on the screen: on the photo that is 100, 100.
    const near = around(WHOLE, 2.5, { x: 100, y: 300 }, phone);
    expect(onScreen(near, { x: 100, y: 100 })).toEqual({ x: 100, y: 300 });
    // And from there on to any other size.
    const nearer = around(near, 4, { x: 100, y: 300 }, phone);
    expect(onScreen(nearer, { x: 100, y: 100 })).toEqual({ x: 100, y: 300 });
    expect(around(nearer, 1, { x: 100, y: 300 }, phone)).toEqual(WHOLE);
  });
});

describe("atRest", () => {
  it("leaves no gap at the edge of the screen a larger photo reaches", () => {
    const { x, y } = atRest({ x: 300, y: 300, k: 2.5 }, phone);
    expect(onScreen({ x, y, k: 2.5 }, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    const other = atRest({ x: -5000, y: -5000, k: 2.5 }, phone);
    expect(onScreen(other, { x: 400, y: 400 })).toEqual({ x: 400, y: 800 });
  });

  it("keeps a side that is smaller than the screen in the middle", () => {
    // 1.5 times as large the photo is 600 high on a screen of 800.
    const { y } = atRest({ x: 0, y: 999, k: 1.5 }, phone);
    expect(onScreen({ x: 0, y, k: 1.5 }, { x: 0, y: 0 }).y).toBe(100);
    expect(atRest(WHOLE, phone)).toEqual(WHOLE);
  });

  it("leaves a photo alone that lies within its ends", () => {
    const view = { x: -200, y: -210, k: 2.5 };
    expect(atRest(view, phone)).toEqual(view);
    expect(held(view, phone)).toEqual(view);
  });
});

describe("under a finger", () => {
  it("gives way past an end, but less than it is pulled", () => {
    const end = atRest({ x: 100, y: -200, k: 2.5 }, phone).x;
    const { x } = held({ x: end + 100, y: -200, k: 2.5 }, phone);
    expect(x).toBeGreaterThan(end);
    expect(x).toBeLessThan(end + 50);
  });

  it("does the same with how large it gets", () => {
    expect(heldSize(2)).toBe(2);
    expect(heldSize(CLOSEST + 1)).toBeGreaterThan(CLOSEST);
    expect(heldSize(CLOSEST + 1)).toBeLessThan(CLOSEST + 0.5);
    expect(heldSize(0.5)).toBeLessThan(1);
    expect(heldSize(0.5)).toBeGreaterThan(0.7);
  });
});

describe("underMouse", () => {
  const screen: Room = { width: 1000, height: 600, photoWidth: 500, photoHeight: 500 };

  it("shows the whole photo from edge to edge as the mouse crosses the screen", () => {
    const at = (x: number, y: number) => underMouse({ x, y }, 3, screen);
    expect(onScreen(at(0, 0), { x: 0, y: 0 }, screen)).toEqual({ x: 0, y: 0 });
    expect(onScreen(at(1000, 600), { x: 500, y: 500 }, screen)).toEqual({ x: 1000, y: 600 });
    expect(onScreen(at(500, 300), { x: 250, y: 250 }, screen)).toEqual({ x: 500, y: 300 });
  });

  it("does not move the side that fits", () => {
    // 1.5 times as large the photo is 750 wide on a screen of 1000.
    expect(underMouse({ x: 0, y: 0 }, 1.5, screen).x).toBe(underMouse({ x: 1000, y: 0 }, 1.5, screen).x);
  });
});
