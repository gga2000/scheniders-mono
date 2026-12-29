// The goal's net: a honeycomb of cords tied to the posts, the bar and the
// ground, hanging back between them. Pure numbers, in pixels of the goal's own
// box; `paint.ts` draws it, `use-goal.ts` lets it move.

export interface Knot {
  x: number;
  y: number;
  /** How far behind the goal's mouth. */
  z: number;
  /** Where it was a tick ago. */
  ox: number;
  oy: number;
  oz: number;
  /** Where it hangs at rest. */
  rx: number;
  ry: number;
  rz: number;
  /** Tied to the frame or the ground. */
  tied: boolean;
}

interface Cord {
  a: number;
  b: number;
  /** As far as its knots can be from each other. */
  long: number;
}

export interface Net {
  wide: number;
  high: number;
  /** Width of a cell. */
  cell: number;
  knots: Knot[];
  cords: Cord[];
}

/** Something round that pushes the net back. */
export interface Push {
  x: number;
  y: number;
  z: number;
  r: number;
}

/** A tick of the net's time, in ms. */
export const TICK = 1000 / 120;

/** A cell of the honeycomb is this much higher than wide, two rows of it. */
export const CELL_RATIO = Math.sqrt(3);
/** The net's depth, in cells, and how loose its cords are. */
const DEEP = 1.25;
const SLACK = 1.045;
/** What a knot keeps of its speed each tick, and how it is drawn back. */
const KEEPS = 0.984;
const DRAWN = 0.011;
const DRAWN_BACK = 0.009;
/** Rounds in which the cords pull their knots together. */
const ROUNDS = 7;

const depthAt = (u: number, v: number) => Math.sin(Math.PI * u) ** 0.35 * Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.82)) ** 0.7;

export function makeNet(wide: number, high: number, cell: number): Net {
  const across = Math.max(2, 2 * Math.round(wide / cell));
  const down = Math.max(2, 2 * Math.round(high / (cell * CELL_RATIO)));
  const dx = wide / across;
  const dy = high / down;
  const knots: Knot[] = [];
  for (let r = 0; r <= down; r++)
    for (let c = 0; c <= across; c++) {
      const u = c / across;
      const v = r / down;
      const edge = r === 0 || r === down;
      const zigzag = edge ? 0 : ((c + r) % 2 ? -1 : 1) * (dy / 6);
      const x = c * dx + (edge ? 0 : Math.sin(v * 7 + u * 3) * cell * 0.035);
      const y = r * dy + zigzag + Math.sin(v * Math.PI) * cell * 0.12 * (1 + 0.5 * Math.sin(u * 9 + 1));
      const z = cell * DEEP * depthAt(u, v);
      knots.push({ x, y, z, ox: x, oy: y, oz: z, rx: x, ry: y, rz: z, tied: edge || c === 0 || c === across });
    }
  const cords: Cord[] = [];
  const tie = (a: number, b: number) => {
    const [p, q] = [knots[a], knots[b]];
    cords.push({ a, b, long: Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) * SLACK });
  };
  const at = (c: number, r: number) => r * (across + 1) + c;
  for (let r = 0; r <= down; r++)
    for (let c = 0; c <= across; c++) {
      if (c < across && r > 0 && r < down) tie(at(c, r), at(c + 1, r));
      if (r < down && (c + r) % 2 === 0) tie(at(c, r), at(c, r + 1));
    }
  return { wide, high, cell, knots, cords };
}

/** One tick of the net's time. Answers how much it still moves. */
export function moveNet({ knots, cords }: Net, push?: Push | null): number {
  let moves = 0;
  for (const k of knots) {
    if (k.tied) continue;
    const vx = (k.x - k.ox) * KEEPS;
    const vy = (k.y - k.oy) * KEEPS;
    const vz = (k.z - k.oz) * KEEPS;
    k.ox = k.x;
    k.oy = k.y;
    k.oz = k.z;
    k.x += vx + (k.rx - k.x) * DRAWN;
    k.y += vy + (k.ry - k.y) * DRAWN;
    k.z += vz + (k.rz - k.z) * DRAWN_BACK;
    moves += vx * vx + vy * vy + vz * vz;
    if (!push) continue;
    const off = push.r * push.r - (k.x - push.x) ** 2 - (k.y - push.y) ** 2;
    if (off > 0) k.z = Math.max(k.z, push.z + Math.sqrt(off) * 0.8);
  }
  for (let round = 0; round < ROUNDS; round++)
    for (const { a, b, long } of cords) {
      const p = knots[a];
      const q = knots[b];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const dz = q.z - p.z;
      const far = Math.hypot(dx, dy, dz);
      if (far <= long || (p.tied && q.tied)) continue;
      // The free end of a cord tied to the frame gives way alone.
      const over = (far - long) / far;
      const own = p.tied ? 0 : q.tied ? 1 : 0.5;
      p.x += dx * over * own;
      p.y += dy * over * own;
      p.z += dz * over * own;
      q.x -= dx * over * (1 - own);
      q.y -= dy * over * (1 - own);
      q.z -= dz * over * (1 - own);
    }
  return moves;
}

/** How far away the shopper stands, and how high the eye is. */
const AWAY = 900;
const EYE = 0.46;

/** How large a thing so deep in the goal is seen. */
export const shrunk = (z: number) => AWAY / (AWAY + z);

/** Where a point of the goal is seen. */
export function seen({ wide, high }: Net, x: number, y: number, z: number): [x: number, y: number] {
  const k = shrunk(z);
  return [wide / 2 + (x - wide / 2) * k, high * EYE + (y - high * EYE) * k];
}
