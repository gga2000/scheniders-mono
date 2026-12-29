// How the bear moves. He is a soft toy on springs: rub him and he sways, his
// head goes its own way and he shakes with laughter; enough of it and he
// crouches, leaps, whirls once and lands in his next clothes. Heights are in
// bears, so he jumps the same on a phone and on a wide window.

/** One picture of him. */
export interface Pose {
  /** Off the floor. */
  up: number;
  /** How wide and how tall he is just now, against himself. */
  wide: number;
  tall: number;
  /** Degrees: the whole of him, and his head on top of that. */
  lean: number;
  nod: number;
  /** His head sinks into his shoulders. */
  sink: number;
  /** 0 calm, 1 helpless. */
  laugh: number;
}

export interface Tickling {
  /** A finger went over him by this much, in pixels. */
  rub(by: number): void;
  /** Into the next clothes, or these. False while he is still in the air. */
  leap(): boolean;
  /** Somebody not touching him yet: he laughs by himself, then leaps. */
  itch(): void;
  /** In or out of the window. */
  watch(seen: boolean): void;
  free(): void;
}

/** Rubbed this far, in pixels, he can't stand still any longer. */
const ENOUGH = 300;
const CROUCH = 0.15;
const LEAP = 2.25;
const FALL = 8.6;
const WHOLE = (2 * LEAP) / FALL;
/** The top of a leap, in bears. */
export const PEAK = (LEAP * LEAP) / (2 * FALL);

export function tickling({ draw, onLaugh, onChange, onLand }: { draw: (p: Pose) => void; onLaugh: (length: number) => void; onChange: () => void; onLand: () => void }): Tickling {
  let lean = 0;
  let vLean = 0;
  let nod = 0;
  let vNod = 0;
  let squash = 0;
  let vSquash = 0;
  let sink = 0;
  let vSink = 0;
  let laugh = 0;
  /** How long he has been laughing: the word gets longer with it. */
  let long = 0;
  let rubbed = 0;
  let last = 0;
  let itching = 0;
  let clock = 0;
  let phase: "stands" | "crouches" | "flies" = "stands";
  let since = 0;
  let changed = false;
  let up = 0;
  let turn = 0;
  let frame = 0;
  let before = 0;
  let seen = true;
  let said = -1;

  const step = (dt: number) => {
    clock += dt;
    since += dt;
    if (itching > 0) {
      itching -= dt;
      rub(Math.cos(clock * 26) * 900 * dt);
      if (itching <= 0) leap();
    }
    laugh = Math.max(0, laugh - dt * (phase === "stands" ? 0.85 : 0));
    long = laugh > 0.08 ? Math.min(1, long + dt * 0.55 * laugh) : 0;
    const shake = laugh * Math.sin(clock * 44);

    const crouched = phase === "crouches" ? 0.17 : 0;
    vSquash += ((crouched + shake * 0.012 - squash) * 420 - vSquash * 17) * dt;
    squash += vSquash * dt;
    vLean += (-lean * 95 - vLean * 6.5) * dt;
    lean += vLean * dt;
    vNod += ((-lean * 0.35 + Math.sin(clock * 11) * laugh * 3.2 - nod) * 130 - vNod * 7.5) * dt;
    nod += vNod * dt;
    vSink += ((shake * 0.009 - sink) * 520 - vSink * 15) * dt;
    sink += vSink * dt;

    if (phase === "crouches" && since > CROUCH) {
      phase = "flies";
      since = 0;
      changed = false;
      vSquash = -2.4;
      vSink = 0.35;
    } else if (phase === "flies") {
      up = Math.max(0, LEAP * since - (FALL * since * since) / 2);
      const t = Math.min(1, since / (WHOLE * 0.92));
      turn = t * t * (3 - 2 * t);
      // Edge on, nobody sees him change.
      if (!changed && turn >= 0.25) {
        changed = true;
        onChange();
      }
      if (since >= WHOLE) {
        phase = "stands";
        up = 0;
        turn = 0;
        rubbed = 0;
        vSquash = 3.3;
        vSink = 0.5;
        vNod += Math.random() < 0.5 ? -60 : 60;
        onLand();
      }
    }
  };

  const rub = (by: number) => {
    const far = Math.abs(by);
    last = clock;
    laugh = Math.min(1, laugh + far / 150);
    vLean = Math.max(-75, Math.min(75, vLean + by * 1.5));
    vNod = Math.max(-150, Math.min(150, vNod - by * 2.4));
    if (phase === "stands") rubbed += far;
    wake();
  };

  const leap = () => {
    if (phase !== "stands") return false;
    phase = "crouches";
    since = 0;
    laugh = 1;
    wake();
    return true;
  };

  const still = () => phase === "stands" && laugh === 0 && itching <= 0 && Math.abs(lean) + Math.abs(nod) < 0.04 && Math.abs(vLean) + Math.abs(vNod) < 0.5 && Math.abs(squash) + Math.abs(sink) < 0.0006 && Math.abs(vSquash) + Math.abs(vSink) < 0.01;

  const show = () => {
    // Whirling, he is as wide as he shows himself.
    const edge = Math.max(0.05, Math.abs(Math.cos(turn * 2 * Math.PI)));
    draw({ up, wide: (1 + squash * 0.62) * edge, tall: 1 - squash, lean, nod, sink, laugh });
    const length = laugh > 0.08 ? 3 + Math.round(long * 12) : 0;
    if (length !== said) {
      said = length;
      onLaugh(length);
    }
  };

  const tick = (now: number) => {
    frame = 0;
    let dt = Math.min(0.05, (now - before) / 1000 || 0.016);
    before = now;
    for (; dt > 0; dt -= 1 / 240) step(1 / 240);
    // Let go of him after a good rub, or keep at it: he leaps either way.
    if (phase === "stands" && itching <= 0 && (rubbed > ENOUGH || (rubbed > ENOUGH / 3 && clock - last > 0.22))) leap();
    show();
    if (seen && !still()) frame = requestAnimationFrame(tick);
  };

  const wake = () => {
    if (frame || !seen) return;
    before = performance.now();
    frame = requestAnimationFrame(tick);
  };

  return {
    rub,
    leap,
    itch() {
      if (phase !== "stands") return;
      itching = 0.75;
      wake();
    },
    watch(now) {
      seen = now;
      if (now) wake();
    },
    free() {
      cancelAnimationFrame(frame);
      seen = false;
    },
  };
}
