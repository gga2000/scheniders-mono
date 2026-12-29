"use client";

// The kick. The ball is flicked at a piece, or a piece is tapped: the ball
// flies there with a small curve, the net gives way behind it, the piece swings
// on its cords, and the page hears which one was hit. Then the ball drops,
// bounces and rolls back to its spot.
//
// Net, cords, pieces and ball are written straight to their canvases and
// transforms, so a shot renders nothing but the name of the piece. The net
// moves in ticks of its own, alike on every screen; the ball goes by the clock.
// Where nothing may move, a tap chooses the piece and the picture stands still.

import { useEffect, type RefObject } from "react";
import { motionSpeed } from "../../../helpers/motion-speed";
import { type Ball, FAR, type Flight, flightOf, resting } from "./flight";
import { makeNet, moveNet, type Net, type Push, seen, shrunk, TICK } from "./net";
import { type Cloth, paintNet, paintTies, type Tie } from "./paint";
import { BOARD, HOLDS } from "./spots";

type Point = [x: number, y: number];

interface Good {
  el: HTMLElement;
  photo: HTMLImageElement | null;
  /** The middle of its place. */
  x: number;
  y: number;
  /** The knots behind it: it goes where they go. */
  near: number[];
  /** Points of the piece, from its middle, and the two knots each hangs from. */
  ties: { x: number; y: number; one: number; other: number }[];
  /** How far the net has carried it. */
  dx: number;
  dy: number;
  dz: number;
  /** Degrees it swings, and how fast. */
  turn: number;
  spin: number;
  size: number;
  grows: number;
}

/** The room a piece takes in the goal when it is the chosen one, from its
 *  middle. */
interface Area {
  x: number;
  y: number;
  wide: number;
  high: number;
}

/** How many knots carry a piece, and how it follows them. */
const NEAR = 10;
const FOLLOWS = 1.05;
/** Each tick: what a push sideways, its own weight and the air do to a swing;
 *  what a hit adds; and how the chosen piece comes to its size. */
const PUSHED = 0.0425;
const RIGHTS = 0.0113;
const AIR = 0.977;
const HIT = 0.95;
const CHOSEN = 1.12;
const GROWS = 0.0225;
const HOLDS_BACK = 0.894;
/** The longest cord, in cells. */
const REACH = 1.25;
/** How far the net gives way, in cells, and how long its dent lasts (ms). */
const GIVE = 2.5;
const DENT = 110;
/** A net that moves less than this stands still. */
const STILL = 0.3;

/** Finger travel that is still a tap (px); how slow a finger may let go of the
 *  ball and still kick it (px a ms); and how far off a piece it may aim. */
const TAP = 6;
const SLOWEST = 0.15;
const OFF = 0.42;
/** The part of a pull that counts for its speed (ms). */
const RECENT = 90;
/** How long the shout stays after the ball is back. */
const SHOUTS = 500;
/** Untouched, the ball is kicked once a visit by itself. */
const SHOW_AFTER = 1300;
let shown = false;

const within = (n: number, least: number, most: number) => Math.min(most, Math.max(least, n));

/** `onHit` hears which piece was chosen. */
export function useGoal(open: RefObject<HTMLElement | null>, pieces: number, onHit: (piece: number) => void) {
  useEffect(() => {
    const room = open.current;
    const part = <T extends HTMLElement>(name: string) => room?.querySelector<T>(`[data-goal=${name}]`);
    const box = part("box");
    const back = part<HTMLCanvasElement>("net");
    const front = part<HTMLCanvasElement>("ties");
    const list = part("goods");
    const ball = part("ball");
    const shade = part("shadow");
    const shout = part("shout");
    const cords = back?.getContext("2d");
    const ties = front?.getContext("2d");
    const skin = ball?.firstElementChild;
    if (!room || !box || !back || !front || !list || !ball || !shade || !cords || !ties || !(skin instanceof HTMLElement)) return;

    let net: Net = makeNet(1, 1, 1);
    let rest: Point[] = [];
    let cloth: Cloth = { cord: "", shade: "" };
    let goods: Good[] = [];
    let chosen = 0;

    // The ball: its place on the ground, in the goal's own measures, where it
    // is now, and how far it has rolled.
    let home = { x: 0, y: 0 };
    let r = 1;
    let now: Ball = { ...home, size: 1, turn: 0, shadow: resting(0, 0, 1) };
    let rolled = 0;

    let flight: (Flight & { flown: number; piece: number | null; met: boolean }) | null = null;
    /** What was asked for while the ball was on its way. */
    let wish: (() => void) | null = null;
    let push: Push | null = null;
    let dent = { x: 0, y: 0, deep: 0 };
    let pace = 1;
    let frame = 0;
    let last = 0;
    let owed = 0;
    let quiet = 0;

    const dented = ([x, y]: Point): Point => {
      if (!dent.deep) return [x, y];
      const pulls = (dent.deep / 520) * Math.exp(-Math.hypot(x - dent.x, y - dent.y) / (r * FAR * 2.1));
      return [x - (x - dent.x) * pulls, y - (y - dent.y) * pulls];
    };
    const looks = (i: number) => {
      const { x, y, z } = net.knots[i];
      return dented(seen(net, x, y, z));
    };

    const draw = () => {
      const at = net.knots.map((_, i) => looks(i));
      paintNet(cords, net, at, cloth);
      const held: Tie[] = [];
      for (const g of goods) {
        const size = shrunk(g.dz * 1.7) * g.size;
        const x = g.dx * FOLLOWS;
        const y = g.dy * FOLLOWS;
        g.el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${g.turn.toFixed(2)}deg) scale(${size.toFixed(4)})`;
        // No cord holds a photo that has not come yet.
        if (g.photo && !g.photo.complete) continue;
        const cos = Math.cos((g.turn * Math.PI) / 180) * size;
        const sin = Math.sin((g.turn * Math.PI) / 180) * size;
        for (const t of g.ties) held.push([[g.x + x + t.x * cos - t.y * sin, g.y + y + t.x * sin + t.y * cos], at[t.one], at[t.other]]);
      }
      paintTies(ties, net, held, cloth);
    };

    const put = (b: Ball) => {
      now = b;
      ball.style.transform = `translate3d(${(b.x - home.x).toFixed(2)}px,${(b.y - home.y).toFixed(2)}px,0) scale(${b.size.toFixed(4)})`;
      const picture = (((Math.round(rolled + b.turn) % 12) + 12) % 12) / 11;
      skin.style.backgroundPositionX = `${(picture * 100).toFixed(2)}%`;
      const lies = resting(home.x, home.y, r);
      shade.style.transform = `translate3d(${(b.shadow.x - lies.x).toFixed(2)}px,${(b.shadow.y - lies.y).toFixed(2)}px,0) scale(${b.shadow.size.toFixed(4)})`;
      shade.style.opacity = b.shadow.dark.toFixed(3);
    };
    const lie = (x = home.x, y = home.y) => put({ x, y, size: 1, turn: 0, shadow: resting(x, y, r) });

    /** The two knots a cord goes to from a point: one to each side of it, away
     *  from its own piece, or else beside it. None runs across a neighbour. */
    const knotsBy = (x: number, y: number, way: 1 | -1, own: Area, areas: Area[]) => {
      const best = [
        { cost: Infinity, i: -1 },
        { cost: Infinity, i: -1 },
      ];
      rest.forEach(([kx, ky], i) => {
        const dx = (kx - x) / net.cell;
        const dy = ((ky - y) * way) / net.cell;
        if (Math.hypot(dx, dy) > REACH) return;
        const away = dy > 0.12;
        if (areas.some((a) => (a !== own || !away) && Math.abs(kx - a.x) < a.wide / 2 && Math.abs(ky - a.y) < a.high / 2)) return;
        const cost = Math.abs(dx) + Math.abs(dy - 0.35) * 1.2 + (away ? 0 : 1);
        const side = best[dx < 0 ? 0 : 1];
        if (cost < side.cost) Object.assign(side, { cost, i });
      });
      const [one, other] = best.map((b) => b.i);
      return one < 0 && other < 0 ? null : { one: one < 0 ? other : one, other: other < 0 ? one : other };
    };

    const holdOf = (place: HTMLElement) => HOLDS[place.dataset.hold ?? ""] ?? BOARD;
    const areaOf = (place: HTMLElement): Area => {
      const { ratio } = holdOf(place);
      const wide = Math.min(place.offsetWidth, place.offsetHeight * ratio) * CHOSEN;
      return { x: place.offsetLeft + place.offsetWidth / 2, y: place.offsetTop + place.offsetHeight / 2, wide, high: wide / ratio };
    };
    const hang = (place: HTMLElement, i: number, areas: Area[]): Good => {
      const el = place.firstElementChild as HTMLElement;
      const { x, y, wide, high } = areas[i];
      const near = rest
        .map(([kx, ky], k) => ({ k, far: Math.hypot(kx - x, (ky - y) * 1.1) }))
        .sort((a, b) => a.far - b.far)
        .slice(0, NEAR)
        .map(({ k }) => k);
      return {
        el,
        photo: el.querySelector("img"),
        x,
        y,
        near,
        ties: holdOf(place).ties.flatMap(([u, v]) => {
          const at = { x: (u - 0.5) * wide, y: (v - 0.5) * high };
          const knots = knotsBy(x + at.x, y + at.y, v < 0.5 ? -1 : 1, areas[i], areas);
          return knots ? [{ x: at.x / CHOSEN, y: at.y / CHOSEN, ...knots }] : [];
        }),
        dx: 0,
        dy: 0,
        dz: 0,
        turn: 0,
        spin: 0,
        size: i === chosen ? CHOSEN : 1,
        grows: 0,
      };
    };

    const build = () => {
      // A cell of the net is 1em wide; the cords and their shade are its colours.
      const { fontSize, color, outlineColor } = getComputedStyle(back);
      cloth = { cord: color, shade: outlineColor };
      net = makeNet(Math.max(1, box.offsetWidth), Math.max(1, box.offsetHeight), Math.max(8, parseFloat(fontSize)));
      rest = net.knots.map((k) => seen(net, k.rx, k.ry, k.rz));
      const sharp = Math.min(window.devicePixelRatio || 1, 2);
      for (const [canvas, ctx] of [[back, cords], [front, ties]] as const) {
        canvas.width = Math.round(net.wide * sharp);
        canvas.height = Math.round(net.high * sharp);
        ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
      }
      const hung = [...list.children] as HTMLElement[];
      const areas = hung.map(areaOf);
      goods = hung.map((place, i) => hang(place, i, areas));
      r = ball.offsetWidth / 2;
      home = { x: ball.offsetLeft + r - box.offsetLeft, y: ball.offsetTop + r - box.offsetTop };
      flight = wish = push = null;
      dent.deep = 0;
      lie();
      draw();
      room.dataset.live = "";
    };

    /** One tick of the net and of what hangs in it. Answers whether it moves. */
    const tick = (): boolean => {
      let moves = moveNet(net, push) > STILL;
      goods.forEach((g, i) => {
        const before = g.dx;
        g.dx = g.dy = g.dz = 0;
        for (const k of g.near) {
          const [x, y] = looks(k);
          g.dx += (x - rest[k][0]) / g.near.length;
          g.dy += (y - rest[k][1]) / g.near.length;
          g.dz += (net.knots[k].z - net.knots[k].rz) / g.near.length;
        }
        g.spin = (g.spin - (g.dx - before) * PUSHED - g.turn * RIGHTS) * AIR;
        g.turn += g.spin;
        const goal = i === chosen ? CHOSEN : 1;
        g.grows = (g.grows + (goal - g.size) * GROWS) * HOLDS_BACK;
        g.size += g.grows;
        if (Math.abs(g.spin) > 0.004 || Math.abs(g.turn) > 0.04 || Math.abs(goal - g.size) > 0.0005) moves = true;
      });
      return moves;
    };

    const choose = (piece: number) => {
      chosen = piece;
      onHit(piece);
    };
    const meet = (piece: number | null) => {
      if (piece !== null) {
        goods[piece].spin += now.x < goods[piece].x ? HIT : -HIT;
        choose(piece);
      }
      room.dataset.scored = "";
      shout?.animate([{ scale: 0.55 }, { scale: 1.12 }, { scale: 0.97 }, { scale: 1 }], { duration: 460 * pace, easing: "cubic-bezier(.2,.9,.3,1)" });
    };

    const fly = (spent: number) => {
      if (!flight) return;
      flight.flown += spent;
      const at = flight.at(flight.flown);
      put(at);
      if (!flight.met && flight.flown >= flight.meets) {
        flight.met = true;
        meet(flight.piece);
      }
      push = at.deep === undefined ? null : { x: at.x, y: at.y, z: at.deep, r: r * FAR * 1.25 };
      if (push) dent = { x: at.x, y: at.y, deep: push.z };
      if (wish && flight.flown >= flight.drops) {
        const again = wish;
        wish = null;
        return again();
      }
      if (flight.flown < flight.ends) return;
      flight = null;
      rolled += at.turn;
      lie();
      quiet = window.setTimeout(() => delete room.dataset.scored, SHOUTS);
    };

    const step = (time: number) => {
      const spent = Math.min(time - last, 50) / pace;
      last = time;
      fly(spent);
      if (!push) dent.deep = dent.deep > 0.5 ? dent.deep * Math.exp(-spent / DENT) : 0;
      let moves = Boolean(flight) || dent.deep > 0;
      for (owed += spent; owed >= TICK; owed -= TICK) if (tick()) moves = true;
      draw();
      frame = moves ? requestAnimationFrame(step) : 0;
    };
    const run = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    };

    const kick = (to: { x: number; y: number }, piece: number | null, force = 1) => {
      const speed = motionSpeed();
      if (!speed) {
        if (piece === null) return;
        choose(piece);
        goods.forEach((g, i) => (g.size = i === chosen ? CHOSEN : 1));
        return draw();
      }
      if (flight && flight.flown < flight.drops) {
        // The same piece once more, before the ball is there: that is one kick.
        if (piece === null || piece !== flight.piece) wish = () => kick(to, piece, force);
        return;
      }
      pace = speed;
      window.clearTimeout(quiet);
      rolled += now.turn;
      const { x, y, size } = now;
      flight = { ...flightOf({ from: { x, y, size }, to, home, r, foot: net.high, give: net.cell * GIVE, force }), flown: 0, piece, met: false };
      run();
    };
    const kickAt = (piece: number, force?: number) => {
      const { x, y } = goods[piece];
      kick({ x, y: y + 4 }, piece, force);
    };

    // Before anyone has touched it.
    let hint = 0;
    const touched = () => {
      shown = true;
      window.clearTimeout(hint);
    };

    // Where the finger was last, for how fast and which way it goes.
    let grip: { x: number; y: number; pulled: boolean; trail: { x: number; y: number; t: number }[] } | null = null;
    // The click that ends a pull kicks no second ball.
    let pulledIt = false;
    const press = (e: PointerEvent) => {
      pulledIt = false;
      if (e.button !== 0 || !e.isPrimary || !motionSpeed()) return;
      grip = { x: e.clientX, y: e.clientY, pulled: false, trail: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
      ball.setPointerCapture(e.pointerId);
    };
    const pull = (e: PointerEvent) => {
      if (!grip || !e.isPrimary) return;
      const recent = grip.trail.filter(({ t }) => e.timeStamp - t < RECENT);
      grip.trail = [...(recent.length > 0 ? recent : grip.trail.slice(-1)), { x: e.clientX, y: e.clientY, t: e.timeStamp }];
      const dx = e.clientX - grip.x;
      const dy = e.clientY - grip.y;
      if (!grip.pulled && Math.hypot(dx, dy) < TAP) return;
      grip.pulled = true;
      // One that is still on its way is not held back, only kicked on.
      if (!flight) {
        const x = home.x + within(dx, -r * 1.5, r * 1.5);
        const y = home.y + within(dy, -r * 1.5, r * 0.5);
        put({ x, y, size: 1, turn: dy * -0.12, shadow: resting(x, y, r) });
      }
      if (dy < -r * 1.1) release();
    };
    /** A finger that lets go: the way it went is where the ball goes. */
    const release = () => {
      if (!grip) return;
      const { pulled, trail } = grip;
      grip = null;
      if (!pulled) return;
      pulledIt = true;
      const from = trail[0];
      const to = trail[trail.length - 1];
      const time = Math.max(8, to.t - from.t);
      const vx = (to.x - from.x) / time;
      const vy = (to.y - from.y) / time;
      const speed = Math.hypot(vx, vy);
      if (speed < SLOWEST || vy > -0.05) return returns();
      const angle = Math.atan2(vx, -vy);
      const strong = within(0.35 + speed * 0.32, 0, 1);
      const [aim] = goods
        .map((g, i) => {
          const off = Math.abs(Math.atan2(g.x - now.x, home.y - g.y) - angle);
          return { i, off, cost: off + Math.abs((home.y - g.y) / home.y - strong) * 0.35 };
        })
        .sort((a, b) => a.cost - b.cost);
      if (aim && aim.off < OFF) return kickAt(aim.i, speed / 3);
      const edge = r * FAR * 1.4;
      const y = within(home.y * (1 - strong), edge, net.high - edge);
      kick({ x: within(now.x + Math.tan(angle) * (home.y - y), edge, net.wide - edge), y }, null, speed / 3);
    };
    const returns = () => {
      if (flight) return;
      const { x, y } = now;
      const from = { translate: `${x - home.x}px ${y - home.y}px` };
      lie();
      for (const el of [ball, shade]) el.animate([from, { translate: "0px 0px" }], { duration: 260, easing: "cubic-bezier(.3,1.5,.5,1)" });
    };

    const letGo = (e: PointerEvent) => {
      pull(e);
      release();
    };
    const lose = () => {
      if (!grip) return;
      grip = null;
      returns();
    };

    const play = (e: MouseEvent) => {
      // A key clicks with no detail: nothing was pulled.
      if (pulledIt && e.detail > 0) return void (pulledIt = false);
      kickAt((chosen + 1) % pieces);
    };
    const pieceOf = (target: EventTarget | null) => goods.findIndex((g) => target instanceof Node && g.el.contains(target));
    const tap = (e: MouseEvent) => {
      const piece = pieceOf(e.target);
      if (piece < 0 || piece === chosen || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      kickAt(piece);
    };
    const focus = (e: FocusEvent) => {
      const piece = pieceOf(e.target);
      if (piece < 0 || piece === chosen || !(e.target as HTMLElement).matches(":focus-visible")) return;
      choose(piece);
      if (motionSpeed()) return run();
      goods.forEach((g, i) => (g.size = i === chosen ? CHOSEN : 1));
      draw();
    };

    const stop = new AbortController();
    const { signal } = stop;
    ball.addEventListener("pointerdown", press, { signal });
    ball.addEventListener("pointermove", pull, { signal });
    ball.addEventListener("pointerup", letGo, { signal });
    ball.addEventListener("pointercancel", lose, { signal });
    ball.addEventListener("click", play, { signal });
    list.addEventListener("click", tap, { signal, capture: true });
    list.addEventListener("focusin", focus, { signal });
    list.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
    list.addEventListener("load", () => void (frame || draw()), { signal, capture: true });
    for (const kind of ["pointerdown", "scroll", "wheel", "keydown"]) window.addEventListener(kind, touched, { signal, once: true, passive: true });

    build();
    const size = new ResizeObserver(() => {
      if (box.offsetWidth !== net.wide || box.offsetHeight !== net.high) build();
    });
    size.observe(box);
    // The store editor's preview paints the shop in new colours as it stands.
    const shop = room.closest("[data-store-root]");
    const colours = new MutationObserver(build);
    if (shop) colours.observe(shop, { attributes: true, attributeFilter: ["style"] });
    const watch = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        window.clearTimeout(hint);
        if (isIntersecting && !shown && motionSpeed()) hint = window.setTimeout(() => (touched(), kickAt(1 % pieces)), SHOW_AFTER);
      },
      { threshold: 0.6 },
    );
    watch.observe(box);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(quiet);
      window.clearTimeout(hint);
      size.disconnect();
      colours.disconnect();
      watch.disconnect();
      stop.abort();
    };
  }, [open, pieces, onHit]);
}
