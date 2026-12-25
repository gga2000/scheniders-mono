// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { plantScene, type Parts, type Scene } from "./watering";

const paint = vi.hoisted(() => vi.fn());
vi.mock("./painted-wall", () => ({ wallPainter: () => ({ write: vi.fn(), paint, free: vi.fn() }), cutWord: () => document.createElement("canvas") }));

const SCENE: Scene = {
  clip: "grow",
  rests: [0, 1.8, 3.25, 4.5],
  word: { x: 0.06, y: 0.27, w: 0.88, h: 0.2 },
  pot: { x: 0.5, half: 0.17, soil: 0.735 },
  ledge: 0.905,
  stands: [0.905, 0.828],
  pours: [[0.769, 0.431]],
};

/** The photo of the wall, there or still on its way. */
function photo(there: boolean): HTMLImageElement {
  const img = document.createElement("img");
  Object.defineProperties(img, { complete: { configurable: true, get: () => there }, naturalWidth: { get: () => (there ? 1080 : 0) } });
  return img;
}

let turn: () => void;

function parts(poster: HTMLImageElement): Parts & { width: number } {
  const el = (tag: string) => document.createElement(tag);
  const made = { stage: el("div"), wall: document.createElement("canvas"), rain: document.createElement("canvas"), carrier: el("div"), can: el("div"), rose: el("span"), clip: document.createElement("video"), poster, width: 390 };
  Object.defineProperty(made.stage, "clientWidth", { get: () => made.width });
  made.stage.getBoundingClientRect = () => new DOMRect(0, 0, made.width, made.width * 1.78);
  return made;
}

describe("the painted wall", () => {
  beforeEach(() => {
    paint.mockClear();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(changed: () => void) {
          turn = changed;
        }
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows once its photo is there", async () => {
    const painted = vi.fn();
    const scene = plantScene(parts(photo(true)), SCENE, 0, painted);
    await scene.say("اسقيها", false);
    expect(paint).toHaveBeenCalledOnce();
    expect(painted).toHaveBeenLastCalledWith(true);
    scene.free();
  });

  it("steps aside for the plain photo while a turned phone fetches a larger one", async () => {
    const painted = vi.fn();
    const poster = photo(true);
    const all = parts(poster);
    const scene = plantScene(all, SCENE, 0, painted);
    await scene.say("اسقيها", false);
    const before = all.wall.width;

    Object.defineProperty(poster, "complete", { get: () => false });
    all.width = 664;
    turn();
    expect(painted).toHaveBeenLastCalledWith(false);
    // The old picture is not wiped: an empty wall is a black one.
    expect(all.wall.width).toBe(before);
    scene.free();
  });
});
