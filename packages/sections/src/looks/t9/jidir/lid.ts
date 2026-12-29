// The lid of the pot, held by the finger. It hangs from the knob while it is
// carried, floats on the steam once it is off, and drops back with a clatter.
// Left alone it hops a little, the way a lid does over a boiling pot.

import type { Steam } from "./steam";

export interface Lid {
  /** The finger is on it, this far from where it took hold (css pixels). */
  carry(dx: number, dy: number): void;
  grab(): void;
  drop(): void;
  lift(): void;
  shut(): void;
  free(): void;
}

export interface LidPlan {
  /** Where the lid floats once it is off: from its place on the pot, in css pixels and degrees. */
  off: { x: number; y: number; turn: number };
  /** Half the lid's width: how far a tilt moves its rim. */
  half: number;
}

type Way = "on" | "carried" | "off";

const GRAVITY = 2600;

export function lidOnPot(
  el: HTMLElement,
  steam: Steam | null,
  plan: LidPlan,
  /** How far off the pot it is, 0 to 1, on every step it moves. */
  moved: (off: number) => void,
  settled: (off: boolean) => void,
  /** It is off already. */
  opened = false,
): Lid {
  const at = opened ? { ...plan.off } : { x: 0, y: 0, turn: 0 };
  const go = { x: 0, y: 0, turn: 0 };
  const hand = { x: 0, y: 0, fromX: 0, fromY: 0 };
  let way: Way = opened ? "off" : "on";
  let clock = 0;
  let last = 0;
  let frame = 0;
  let hop = 1.2;
  let told = opened;
  /** When it came off: the first cloud is thick, then the dish can be seen. */
  let since = opened ? -2 : 0;

  const show = () => {
    el.style.transform = `translate3d(${at.x.toFixed(2)}px,${at.y.toFixed(2)}px,0) rotate(${at.turn.toFixed(3)}deg)`;
    moved(Math.min(1, Math.max(0, at.y / plan.off.y)));
  };

  const pull = (to: { x: number; y: number; turn: number }, stiff: number, damp: number, dt: number) => {
    go.x += ((to.x - at.x) * stiff - go.x * damp) * dt;
    go.y += ((to.y - at.y) * stiff - go.y * damp) * dt;
    go.turn += ((to.turn - at.turn) * stiff * 0.5 - go.turn * damp * 0.45) * dt;
  };

  const step = (now: number) => {
    frame = 0;
    const dt = Math.min(0.034, last ? (now - last) / 1000 : 0.016);
    last = now;
    clock += dt;
    const n = Math.ceil(dt / 0.006);
    for (let i = 0; i < n; i++) move(dt / n);
    const lift = Math.min(1, Math.max(0, at.y / plan.off.y));
    const thin = way === "off" ? Math.max(0.22, 1.15 - (clock - since) * 0.75) : 1;
    steam?.heat(way === "on" ? 0 : Math.min(1, lift * 2.4) * thin);
    if (Math.abs(go.x) + Math.abs(go.y) > 60) steam?.push(plan.half + at.x, at.y, go.x, go.y);
    show();
    const still = way === "on" && at.y === 0 && Math.abs(go.turn) < 2 && Math.abs(at.turn) < 0.05;
    if (still) {
      at.turn = 0;
      hop -= dt;
      if (hop < 0) {
        hop = 1.6 + Math.random() * 2.2;
        const side = Math.random() < 0.5 ? -1 : 1;
        go.y = -95 - Math.random() * 60;
        go.turn = side * -(26 + Math.random() * 18);
        steam?.hiss(side, 0.8 + Math.random() * 0.5);
      }
    }
    wake();
  };

  const move = (dt: number) => {
    if (way === "carried") pull({ x: hand.x, y: Math.min(hand.y, 6 + Math.abs(hand.x) * 0.02), turn: Math.max(-22, Math.min(22, go.x * 0.022)) }, 420, 32, dt);
    else if (way === "off")
      pull({ x: plan.off.x + Math.sin(clock * 0.9) * 5, y: plan.off.y + Math.sin(clock * 1.35) * 6, turn: plan.off.turn + Math.sin(clock * 1.1) * 1.6 }, 62, 11, dt);
    else {
      go.y += GRAVITY * dt;
      go.x += (-at.x * 260 - go.x * 22) * dt;
      go.turn += (-at.turn * 190 - go.turn * 9) * dt;
    }
    at.x += go.x * dt;
    at.y += go.y * dt;
    at.turn += go.turn * dt;
    // The pot's rim: a tilted lid meets it with its low side first.
    if (way !== "off" && at.y > 0) {
      at.y = 0;
      const hit = go.y;
      go.y = hit > 140 ? -hit * 0.3 : 0;
      if (hit > 420) {
        go.turn += (at.turn >= 0 ? -1 : 1) * Math.min(150, hit * 0.09);
        steam?.hiss(-1, Math.min(1.5, hit / 900));
        steam?.hiss(1, Math.min(1.5, hit / 900));
        navigator.vibrate?.(Math.min(22, Math.round(hit / 80)));
      }
      if (way === "on" && told) {
        told = false;
        settled(false);
      }
    }
    if (at.y === 0 && way === "on") go.turn *= 1 - Math.min(1, dt * 7);
  };

  const wake = () => {
    if (!frame) frame = requestAnimationFrame(step);
  };
  const off = () => {
    if (way !== "off") since = clock;
    way = "off";
    if (!told) {
      told = true;
      settled(true);
    }
  };
  wake();

  return {
    grab: () => {
      way = "carried";
      hand.fromX = hand.x = at.x;
      hand.fromY = hand.y = at.y;
    },
    carry: (dx, dy) => {
      hand.x = hand.fromX + dx;
      hand.y = hand.fromY + dy;
    },
    // Past a third of the way it is off; less, and it falls back on.
    drop: () => {
      if (at.y / plan.off.y > (told ? 0.72 : 0.34)) off();
      else way = "on";
    },
    lift: () => {
      go.y -= 420;
      off();
    },
    shut: () => {
      way = "on";
    },
    free: () => cancelAnimationFrame(frame),
  };
}
