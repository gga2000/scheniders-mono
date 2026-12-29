// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StoreBaseProvider } from "../../../helpers/store-context";
import { RoomWalkClient, type WalkRoom } from "./room-walk.client";
import { useWall, type Wall } from "./wall-store";

const room = (name: string, wall: Wall): WalkRoom => ({
  title: name,
  name,
  tall: `https://x.example/${name}.jpg`,
  wide: "",
  wall,
  side: "left",
  href: "/products",
  linkLabel: "",
  pieces: [],
});
const ROOMS = [room("living", "light"), room("bedroom", "dark"), room("dining", "light")];
const SCREEN = 800;

let calm = false;
beforeEach(() => {
  vi.stubGlobal("innerHeight", SCREEN);
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: calm, media }));
  // Drawn at once: the page is not scrolled for real.
  vi.stubGlobal("requestAnimationFrame", (draw: () => void) => (draw(), 0));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** What the header is told, and the share of the next room's door that is
 *  open, once the shopper has walked `walked` screens into the house. */
function at(walked: number) {
  const { container } = render(
    <StoreBaseProvider base="">
      <RoomWalkClient rooms={ROOMS} locale="ar" />
    </StoreBaseProvider>,
  );
  const house = container.querySelector("[data-t4-rooms]");
  if (!house) throw new Error("no rooms");
  const top = -walked * SCREEN;
  vi.spyOn(house, "getBoundingClientRect").mockReturnValue({ top, bottom: top + ROOMS.length * SCREEN } as DOMRect);
  window.dispatchEvent(new Event("scroll"));
  const next = container.querySelectorAll<HTMLElement>("[data-room]")[1];
  const seen = { wall: useWall.getState().wall, door: Number(next?.style.getPropertyValue("--h")) };
  cleanup();
  return seen;
}

describe("the wall the header writes on", () => {
  it("changes only when the next room's door has risen past the header", () => {
    calm = false;
    expect(at(0.8)).toMatchObject({ wall: "light" });
    expect(at(0.8).door).toBeLessThan(1);
    expect(at(1)).toEqual({ wall: "dark", door: 1 });
    expect(at(2)).toMatchObject({ wall: "light" });
  });

  it("changes with the room where animations are off and the door opens at once", () => {
    calm = true;
    expect(at(0.6)).toEqual({ wall: "light", door: 0 });
    expect(at(0.8)).toEqual({ wall: "dark", door: 1 });
  });

  it("is none of them once the house is behind", () => {
    calm = false;
    expect(at(3).wall).toBeNull();
  });
});
