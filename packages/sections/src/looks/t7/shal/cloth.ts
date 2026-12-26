// A sheet of silk as numbers: a net of points lying on a table, each tied
// softly to its own place and firmly to its neighbours. A finger takes hold
// of it, pulls, lets go; the pull runs through the net as a wave and dies
// down. Everything is in CSS pixels, y down.

/** The points in the net, about: enough to look smooth, few enough for any phone. */
const POINTS = 5200;
/** How fast a pull runs through the cloth, pixels a second. */
const RUNS = 1500;
/** What the finger holds follows it this firmly. */
const GRIP = 2600;

export interface Hold {
  /** The place of the cloth under the finger, where it lies when still. */
  x: number;
  y: number;
  /** How far the finger has taken it. */
  dx: number;
  dy: number;
  /** 0 to 1: how hard the finger presses. */
  press: number;
}

export interface Cloth {
  /** Points across and down, and where each lies when still: x, y, x, y… */
  cols: number;
  rows: number;
  still: Float32Array;
  /** How far each point has moved, and how the light falls on it: x, y, light, x, y, light… */
  moved: Float32Array;
  hold: Hold | null;
  /** Works it out for this much time. False once it lies still again. */
  step(seconds: number): boolean;
  /** How wide a finger holds it. */
  grip: number;
  /** How far the cloth that lies here when still has moved. */
  at(x: number, y: number): [dx: number, dy: number];
  /** What part of the cloth lies under this spot of the room now. */
  under(x: number, y: number): { x: number; y: number };
  /** A push in passing, in pixels a second. */
  push(x: number, y: number, vx: number, vy: number, wide: number): void;
}

export function cloth(w: number, h: number): Cloth {
  const short = Math.min(w, h);
  // It reaches past the room, so a pull from the edge never bares the table.
  const past = Math.max(56, short * 0.16);
  const cell = Math.sqrt(((w + 2 * past) * (h + 2 * past)) / POINTS);
  const cols = Math.ceil((w + 2 * past) / cell) + 1;
  const rows = Math.ceil((h + 2 * past) / cell) + 1;
  const n = cols * rows;
  const still = new Float32Array(n * 2);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      still[(j * cols + i) * 2] = i * cell - past;
      still[(j * cols + i) * 2 + 1] = j * cell - past;
    }
  const ux = new Float32Array(n);
  const uy = new Float32Array(n);
  const vx = new Float32Array(n);
  const vy = new Float32Array(n);
  const moved = new Float32Array(n * 3);

  /** A pull is felt this far away. */
  const reach = Math.min(300, 90 + short * 0.24);
  const wide = Math.min(96, 30 + short * 0.07);
  const back = (RUNS / reach) ** 2;
  const links = (RUNS / cell) ** 2;
  const damp = 6.5;
  // Short enough that a wave never jumps a point.
  const dt = Math.min(1 / 240, cell / RUNS / 2.1);
  let rest = 0;

  const beat = (hold: Hold | null) => {
    for (let j = 1; j < rows - 1; j++) {
      const y = j * cell - past;
      for (let i = 1; i < cols - 1; i++) {
        const k = j * cols + i;
        let ax = (ux[k - 1] + ux[k + 1] + ux[k - cols] + ux[k + cols] - 4 * ux[k]) * links - ux[k] * back - vx[k] * damp;
        let ay = (uy[k - 1] + uy[k + 1] + uy[k - cols] + uy[k + cols] - 4 * uy[k]) * links - uy[k] * back - vy[k] * damp;
        if (hold) {
          const rx = i * cell - past - hold.x;
          const ry = y - hold.y;
          const far = (rx * rx + ry * ry) / (wide * wide);
          if (far < 6) {
            const w8 = Math.exp(-far);
            // Pressed, the cloth gathers a little under the finger.
            const in_ = 0.3 * hold.press;
            ax += (GRIP * (hold.dx - rx * in_ - ux[k]) - 60 * vx[k]) * w8;
            ay += (GRIP * (hold.dy - ry * in_ - uy[k]) - 60 * vy[k]) * w8;
          }
        }
        vx[k] += ax * dt;
        vy[k] += ay * dt;
      }
    }
    for (let k = 0; k < n; k++) {
      ux[k] += vx[k] * dt;
      uy[k] += vy[k] * dt;
    }
  };

  const high = (k: number) => Math.hypot(ux[k], uy[k]);
  const self: Cloth = {
    cols,
    rows,
    still,
    moved,
    grip: wide,
    hold: null,
    at(x, y) {
      const i = Math.min(cols - 1, Math.max(0, Math.round((x + past) / cell)));
      const j = Math.min(rows - 1, Math.max(0, Math.round((y + past) / cell)));
      return [ux[j * cols + i], uy[j * cols + i]];
    },
    step(seconds) {
      rest = Math.min(0.05, rest + seconds);
      while (rest >= dt) {
        beat(self.hold);
        rest -= dt;
      }
      let most = 0;
      for (let j = 1; j < rows - 1; j++)
        for (let i = 1; i < cols - 1; i++) {
          const k = j * cols + i;
          // What the finger has taken along lies higher: one slope of it
          // faces the light, up on the left, the other turns away.
          const slope = (high(k + 1) - high(k - 1)) * 0.55 + (high(k + cols) - high(k - cols)) * 0.8;
          const drawn = ux[k - 1] - ux[k + 1] + uy[k - cols] - uy[k + cols];
          moved[k * 3] = ux[k];
          moved[k * 3 + 1] = uy[k];
          moved[k * 3 + 2] = (slope + drawn * 0.35) / (2 * cell);
          most = Math.max(most, Math.abs(ux[k]) + Math.abs(uy[k]) + (Math.abs(vx[k]) + Math.abs(vy[k])) * 0.05);
        }
      if (self.hold || most > 0.15) return true;
      [ux, uy, vx, vy, moved].forEach((a) => a.fill(0));
      return false;
    },
    under(x, y) {
      let best = 0;
      let near = Infinity;
      for (let k = 0; k < n; k++) {
        const far = (still[k * 2] + ux[k] - x) ** 2 + (still[k * 2 + 1] + uy[k] - y) ** 2;
        if (far < near) {
          near = far;
          best = k;
        }
      }
      return { x: x - ux[best], y: y - uy[best] };
    },
    push(x, y, fx, fy, around) {
      for (let k = 0; k < n; k++) {
        const far = ((still[k * 2] - x) ** 2 + (still[k * 2 + 1] - y) ** 2) / (around * around);
        if (far > 6) continue;
        const w8 = Math.exp(-far);
        vx[k] += fx * w8;
        vy[k] += fy * w8;
      }
    },
  };
  return self;
}
