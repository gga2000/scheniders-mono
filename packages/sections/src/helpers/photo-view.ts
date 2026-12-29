// A photo held by fingers or looked at with a mouse, in numbers: how large it
// is, and how far it lies from its own place in the middle of the screen.
// pdp_gallery.hold draws what these say.

export interface Point {
  x: number;
  y: number;
}

/** `k` times as large as the whole photo, its top left corner moved by `x` and `y`. */
export interface View extends Point {
  k: number;
}

/** The screen, and the whole photo as it stands in the middle of it. */
export interface Room {
  width: number;
  height: number;
  photoWidth: number;
  photoHeight: number;
}

export const WHOLE: View = { x: 0, y: 0, k: 1 };
/** As close as two fingers come. */
export const CLOSEST = 4;

/** What is left of a pull that goes past an end. */
const GIVE = 0.3;
/** The part of the screen at each of its sides where a mouse sees the photo's edge already. */
const RIM = 0.12;

const into = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/** The photo `k` times as large as whole, with what lies under `point` still under it. */
export function around(view: View, k: number, point: Point, room: Room): View {
  const along = (at: number, moved: number, size: number, photo: number) =>
    moved + (at - (size - photo) / 2 - moved) * (1 - k / view.k);
  return {
    k,
    x: along(point.x, view.x, room.width, room.photoWidth),
    y: along(point.y, view.y, room.height, room.photoHeight),
  };
}

/** How far it may lie from its place along one side: a larger one leaves no gap at the screen's edge, a smaller one stays in the middle. */
function ends(size: number, photo: number, k: number): [least: number, most: number] {
  const place = (size - photo) / 2;
  const free = size - photo * k;
  return free < 0 ? [free - place, -place] : [free / 2 - place, free / 2 - place];
}

/** Where it lies once nobody pulls at it. */
export function atRest({ x, y, k }: View, room: Room): View {
  return {
    k,
    x: into(x, ...ends(room.width, room.photoWidth, k)),
    y: into(y, ...ends(room.height, room.photoHeight, k)),
  };
}

/** Where it lies under a finger: past its ends it gives way, but less and less willingly. */
export function held(view: View, room: Room): View {
  const rest = atRest(view, room);
  return { k: view.k, x: rest.x + (view.x - rest.x) * GIVE, y: rest.y + (view.y - rest.y) * GIVE };
}

/** The same for how large two fingers make it. */
export function heldSize(k: number): number {
  const rest = into(k, 1, CLOSEST);
  return rest + (k - rest) * GIVE;
}

/** What a mouse sees of a photo `k` times as large: with the mouse at the screen's left, the photo's left edge. */
export function underMouse(point: Point, k: number, room: Room): View {
  const along = (at: number, size: number, photo: number) => {
    const [least, most] = ends(size, photo, k);
    return most + (least - most) * into((at / size - RIM) / (1 - 2 * RIM), 0, 1);
  };
  return { k, x: along(point.x, room.width, room.photoWidth), y: along(point.y, room.height, room.photoHeight) };
}
