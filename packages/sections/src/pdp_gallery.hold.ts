// What hands do with the photo that fills the screen (pdp_gallery.large):
//
// - it grows out of its place on the page, and goes back into it;
// - a tap comes nearer to what lies under it, the next one shows it whole again;
// - two fingers come as near as they like, one looks around a photo that is
//   near, and a mouse looks around by moving;
// - a whole photo turns to the next one with a pull to the side, and goes back
//   into the page with a pull up or down.
//
// The page's own scrolling has no part in it (`touch-action: none`), so every
// finger is told here from beginning to end. Only transform, clip-path and
// opacity change, and a photo caught in mid-air goes on from where it is.

import { motionSpeed } from "./helpers/motion-speed";
import { pose, shotOf, type Box } from "./helpers/photo-shot";
import { around, atRest, CLOSEST, held, heldSize, underMouse, WHOLE, type Point, type Room, type View } from "./helpers/photo-view";

/** To the photo at the left of the one on show, or at its right. */
export type Side = -1 | 1;

/** The room between two photos, in px. */
export const PHOTO_GAP = 24;

/** At the kit's normal speed (--bk-duration-base 250ms). */
const OPEN_MS = 420;
const CLOSE_MS = 380;
const GLIDE_MS = 340;
/** How far a photo lags behind the mouse. */
const FOLLOW_MS = 200;
const EASE = "cubic-bezier(.32,.72,0,1)";
/** From here on the way back has all but arrived: the page's own photo takes over. */
const GIVE_WAY = 0.65;
const UNCUT = "inset(0px round 0px)";

/** How near a tap comes, and from where on a photo counts as near. */
const TAP = 2.5;
const NEAR = 1.15;
/** A finger that moved less than this has tapped. */
const STILL = 8;
/** Who taps twice to come nearer means it once. */
const TWICE_MS = 350;
/** A pull does what it is for once it is this long (px) or this quick (px per ms). */
const FAR = 90;
const QUICK = 0.5;
/** How long a quick finger keeps the photo going, and over how long its speed is read. */
const SWING_MS = 160;
const READ_MS = 80;

export interface HoldParts {
  dialog: HTMLElement;
  /** What covers the page: the ground behind the photo, and the buttons over it. */
  covers: HTMLElement[];
  /** The photos beside each other. */
  strip: HTMLElement;
}

export interface HoldCalls {
  /** The photo on show. */
  photo: () => HTMLElement | null | undefined;
  /** The same one in its place on the page. */
  onPage: () => HTMLImageElement | null | undefined;
  /** Whether there is a photo at this side. */
  beside: (side: Side) => boolean;
  /** Puts the one at this side on show, before it returns. */
  onTurn: (side: Side) => void;
  onNear: (near: boolean) => void;
  gone: () => void;
}

/** What the fingers on the photo are doing. "tap" and "rest" are still open; only the first can end as a tap. */
type Grip = "tap" | "rest" | "look" | "pinch" | "turn" | "pull";

const css = ({ x, y, k }: View) => `translate(${x}px,${y}px) scale(${k})`;
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** Whether a finger let go of a pull it meant, and was not on its way back. */
const meant = (way: number, speed: number) => speed > QUICK || (way > FAR && speed > -QUICK);

export function holdPhoto({ dialog, covers, strip }: HoldParts, calls: HoldCalls) {
  const gliding = new Map<HTMLElement, Animation>();
  const fingers = new Map<number, Point>();
  let trail: (Point & { t: number })[] = [];
  let grip: Grip = "rest";
  /** Where the fingers, the photo and the strip were when this grip began. */
  let from: { view: View; points: Point[]; shift: number } = { view: WHOLE, points: [], shift: 0 };
  let view = WHOLE;
  let near = false;
  let leaving = false;
  let lastTap = -TWICE_MS;
  /** The frame on the page the photo was taken out of. */
  let place: HTMLElement | null | undefined;

  const roomOf = (photo: HTMLElement): Room => ({
    width: dialog.clientWidth,
    height: dialog.clientHeight,
    photoWidth: photo.offsetWidth,
    photoHeight: photo.offsetHeight,
  });
  const homeOf = (photo: HTMLElement): Box => {
    const { width, height, photoWidth, photoHeight } = roomOf(photo);
    const [left, top] = [(width - photoWidth) / 2, (height - photoHeight) / 2];
    return { left, top, right: left + photoWidth, bottom: top + photoHeight };
  };

  const halt = (part: HTMLElement) => {
    gliding.get(part)?.cancel();
    gliding.delete(part);
  };

  /** Takes a part to its new place, from wherever it is at this moment. */
  const take = (part: HTMLElement, to: Partial<Record<"transform" | "clipPath" | "opacity", string>>, ms: number, done?: () => void) => {
    const now = getComputedStyle(part);
    const start = Object.fromEntries(Object.keys(to).map((key) => [key, now[key as keyof typeof to]]));
    halt(part);
    Object.assign(part.style, to);
    const speed = motionSpeed();
    if (speed === 0) {
      done?.();
      return;
    }
    const glide = part.animate([start, to], { duration: ms * speed, easing: EASE });
    gliding.set(part, glide);
    glide.onfinish = () => {
      gliding.delete(part);
      done?.();
    };
  };

  /** Shows the photo so, at once or on its way there. */
  const look = (photo: HTMLElement, next: View, ms = 0) => {
    view = next;
    if (near !== next.k > NEAR) {
      near = !near;
      calls.onNear(near);
    }
    if (ms > 0) {
      take(photo, { transform: css(next), clipPath: UNCUT }, ms);
      return;
    }
    halt(photo);
    photo.style.transform = css(next);
  };

  /** How far the strip stands from its own place: the photo on show in the middle of the screen. */
  const shiftNow = () => strip.getBoundingClientRect().left - dialog.getBoundingClientRect().left;
  const shift = (x: number, ms = 0) => {
    const transform = `translateX(${x}px)`;
    if (ms > 0) {
      take(strip, { transform }, ms);
      return;
    }
    halt(strip);
    strip.style.transform = transform;
  };

  /** A finger stops what is on its way, where it is. */
  const stopHere = (photo: HTMLElement) => {
    const aside = shiftNow();
    if (gliding.has(strip)) shift(aside);
    if (!gliding.has(photo)) return;
    const { left, top, width } = photo.getBoundingClientRect();
    const home = homeOf(photo);
    look(photo, { x: left - aside - home.left, y: top - home.top, k: width / photo.offsetWidth });
  };

  const cover = (opacity: number, ms = 0) => {
    for (const part of covers) {
      if (ms > 0) take(part, { opacity: String(opacity) }, ms);
      else {
        halt(part);
        part.style.opacity = String(opacity);
      }
    }
  };

  /** The page stays where it is under the photo. */
  const root = document.documentElement;
  const scroll = root.style.overflow;
  const hold = (still: boolean) => {
    root.style.overflow = still ? "hidden" : scroll;
  };

  /** Its place on the page is empty for as long as the photo is out of it. */
  const putBack = () => {
    if (place) place.style.visibility = "";
    place = undefined;
  };
  const takeOut = () => {
    putBack();
    place = calls.onPage()?.closest<HTMLElement>("[data-photo-frame]");
    if (place) place.style.visibility = "hidden";
  };

  const turn = (side: Side) => {
    if (leaving || !calls.beside(side)) return;
    const width = dialog.clientWidth + PHOTO_GAP;
    const aside = shiftNow();
    // The other photo is on show from now on, and comes in from where it stands. Only the ones beside it are drawn: a
    // second turn in a hurry starts no further away than that.
    calls.onTurn(side);
    const photo = calls.photo();
    if (photo) look(photo, WHOLE);
    takeOut();
    shift(Math.min(width, Math.max(-width, aside + side * width)));
    shift(0, GLIDE_MS);
  };

  const leave = () => {
    if (leaving) return;
    leaving = true;
    // On a computer the page's scroll bar comes back, and its photo stands a little further to the side.
    hold(false);
    const photo = calls.photo();
    const back = calls.onPage();
    const own = photo?.querySelector("img");
    const speed = motionSpeed();
    if (!photo || !back || !own?.naturalWidth || speed === 0) {
      calls.gone();
      return;
    }
    // The page's photo is there again a moment before this one has gone, so nothing blinks where they differ (a look
    // may round its corners or carry its ground on).
    const [first, ...rest] = covers;
    take(photo, { ...pose(homeOf(photo), shotOf(back, own)) }, CLOSE_MS);
    if (first) take(first, { opacity: "0" }, CLOSE_MS * GIVE_WAY, putBack);
    for (const part of rest) take(part, { opacity: "0" }, CLOSE_MS * GIVE_WAY);
    const ms = CLOSE_MS * speed;
    strip.animate({ opacity: [1, 0] }, { duration: ms * (1 - GIVE_WAY), delay: ms * GIVE_WAY, fill: "forwards" }).onfinish = calls.gone;
  };

  /** Everything back to where it was before the fingers came. */
  const settle = (photo: HTMLElement) => {
    look(photo, atRest(view.k < NEAR ? WHOLE : view, roomOf(photo)), GLIDE_MS);
    shift(0, GLIDE_MS);
    cover(1, GLIDE_MS);
  };

  const begin = (next: Grip) => {
    grip = next;
    from = { view, points: [...fingers.values()], shift: shiftNow() };
    trail = [];
  };

  const speedOf = (): Point => {
    const [first, last] = [trail[0], trail.at(-1)];
    const t = first && last ? last.t - first.t : 0;
    return first && last && t > 0 ? { x: (last.x - first.x) / t, y: (last.y - first.y) / t } : { x: 0, y: 0 };
  };

  const pointOf = (event: PointerEvent): Point => ({ x: event.clientX, y: event.clientY });

  const onDown = (event: PointerEvent) => {
    // A second finger may join one that has not begun to turn or pull the photo; a third has nothing to do.
    const joins = fingers.size === 1 && grip !== "turn" && grip !== "pull";
    if (leaving || event.button !== 0 || (fingers.size > 0 && !joins)) return;
    if (event.target instanceof Element && event.target.closest("button")) return;
    const photo = calls.photo();
    if (!photo) return;
    stopHere(photo);
    dialog.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, pointOf(event));
    begin(joins ? "pinch" : "tap");
  };

  const onMove = (event: PointerEvent) => {
    const photo = calls.photo();
    if (!photo || leaving) return;
    const room = roomOf(photo);
    const here = pointOf(event);
    const [start, other] = from.points;
    if (event.pointerType === "mouse" && view.k > NEAR) {
      if (fingers.has(event.pointerId) && start && apart(start, here) > STILL) grip = "rest";
      look(photo, underMouse(here, view.k, room), FOLLOW_MS);
      return;
    }
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, here);
    const [finger, second] = [...fingers.values()];
    if (!start || !finger) return;

    if (grip === "pinch") {
      if (!other || !second) return;
      const [was, now] = [middle(start, other), middle(finger, second)];
      const next = around(from.view, heldSize((from.view.k * apart(finger, second)) / Math.max(1, apart(start, other))), was, room);
      look(photo, held({ k: next.k, x: next.x + now.x - was.x, y: next.y + now.y - was.y }, room));
      return;
    }

    const [x, y] = [finger.x - start.x, finger.y - start.y];
    if (grip === "tap" || grip === "rest") {
      if (Math.hypot(x, y) < STILL) return;
      stopHere(photo);
      // From here, or the photo would jump by what the finger has moved so far.
      begin(view.k > NEAR ? "look" : Math.abs(x) > Math.abs(y) && (calls.beside(1) || calls.beside(-1)) ? "turn" : "pull");
      return;
    }
    trail = [...trail.filter(({ t }) => event.timeStamp - t < READ_MS), { ...finger, t: event.timeStamp }];
    if (grip === "look") {
      look(photo, held({ k: from.view.k, x: from.view.x + x, y: from.view.y + y }, room));
    } else if (grip === "turn") {
      // Where there is no other photo it gives way a little and comes back.
      const to = from.shift + x;
      shift(calls.beside(to < 0 ? 1 : -1) ? to : to * 0.3);
    } else {
      const far = Math.min(1, Math.abs(from.view.y + y) / (room.height / 2));
      const next = around(from.view, from.view.k * (1 - far * 0.25), start, room);
      look(photo, { k: next.k, x: next.x + x, y: next.y + y });
      cover(1 - far);
    }
  };

  const tapped = (photo: HTMLElement, event: PointerEvent) => {
    const twice = event.timeStamp - lastTap < TWICE_MS;
    lastTap = event.timeStamp;
    if (twice) return;
    const room = roomOf(photo);
    const here = pointOf(event);
    const { left, top, right, bottom } = photo.getBoundingClientRect();
    if (view.k > NEAR) look(photo, WHOLE, GLIDE_MS);
    else if (here.x < left || here.x > right || here.y < top || here.y > bottom) leave();
    else if (event.pointerType === "mouse") look(photo, underMouse(here, TAP, room), GLIDE_MS);
    else look(photo, atRest(around(WHOLE, TAP, here, room), room), GLIDE_MS);
  };

  const onUp = (event: PointerEvent) => {
    const finger = fingers.get(event.pointerId);
    const photo = calls.photo();
    if (!fingers.delete(event.pointerId) || !finger || !photo || leaving) return;
    const [start] = from.points;
    if (!start) return;
    const [x, y] = [finger.x - start.x, finger.y - start.y];
    const speed = speedOf();
    const side: Side = x < 0 ? 1 : -1;
    if (grip === "turn" && calls.beside(side) && meant(-side * x, -side * speed.x)) {
      turn(side);
      return;
    }
    if (from.shift !== 0 && grip !== "turn") shift(0, GLIDE_MS);
    if (grip === "tap") {
      tapped(photo, event);
    } else if (grip === "pinch") {
      const [one, two] = from.points;
      const room = roomOf(photo);
      const next = view.k > CLOSEST && one && two ? around(view, CLOSEST, middle(one, two), room) : view;
      look(photo, atRest(next.k < NEAR ? WHOLE : next, room), GLIDE_MS);
      // The finger that stays may go on looking around.
      begin("rest");
    } else if (grip === "look") {
      const swing = { k: view.k, x: view.x + speed.x * SWING_MS, y: view.y + speed.y * SWING_MS };
      look(photo, atRest(swing, roomOf(photo)), GLIDE_MS * 1.4);
    } else if (grip === "pull" && meant(Math.abs(y), Math.sign(y) * speed.y)) {
      leave();
    } else if (grip !== "rest") {
      settle(photo);
    }
  };

  /** The phone took the fingers away: a call, or its own swipe. */
  const onCancel = () => {
    fingers.clear();
    grip = "rest";
    const photo = calls.photo();
    if (photo && !leaving) settle(photo);
  };

  /** The phone was turned: the page has laid everything out anew. */
  const onResize = () => {
    const photo = calls.photo();
    if (photo && !leaving && view.k !== 1) look(photo, WHOLE);
  };

  const open = () => {
    const photo = calls.photo();
    const shown = calls.onPage();
    if (photo && shown?.naturalWidth && motionSpeed() > 0) {
      Object.assign(photo.style, pose(homeOf(photo), shotOf(shown, shown)));
      take(photo, { transform: css(WHOLE), clipPath: UNCUT }, OPEN_MS);
    }
    for (const part of covers) part.style.opacity = "0";
    cover(1, OPEN_MS);
    takeOut();
    hold(true);
  };

  open();
  dialog.addEventListener("pointerdown", onDown);
  dialog.addEventListener("pointermove", onMove);
  dialog.addEventListener("pointerup", onUp);
  dialog.addEventListener("pointercancel", onCancel);
  window.addEventListener("resize", onResize);

  return {
    turn,
    leave,
    stop: () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointermove", onMove);
      dialog.removeEventListener("pointerup", onUp);
      dialog.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("resize", onResize);
      for (const glide of gliding.values()) glide.cancel();
      putBack();
      hold(false);
    },
  };
}

export type Hold = ReturnType<typeof holdPhoto>;
