// A fridge, a washer, a cooker is a box, and the shop has written down how wide
// and how high it is. So in an ordinary photo of a shop or a kitchen its front
// is the one large upright rectangle of just that shape: its four edges are the
// four lines where the colour changes most, all the way along. Where that is
// not beyond doubt (another shape of thing, a machine cut by the photo's edge,
// a white one before a white wall) there is no answer.

/** A point, in parts of the photo from its top left corner. */
type Point = readonly [x: number, y: number];

/** The front of a machine: its corners from the top left one, clockwise. */
export type Front = readonly [Point, Point, Point, Point];

/** A photo's pixels (red, green, blue, alpha, one after another), read as a square with `side` of them to a row. */
export type ReadPhoto = (side: number) => ArrayLike<number> | null;

/** How finely the photo is read to find the machine, and then to lay its edges. */
const SEARCH = 128;
const EDGES = 384;

/** A stronger change of colour says no more than this one: a white machine before a black wall is as clear as a red one. */
const CLEAR = 48;
/** A change this small still is an edge. */
const FAINT = 9;

/** How much narrower or wider than it is a front looks to a camera that stands beside, above or below it. */
const SEEN_AS = [0.84, 0.92, 1, 1.09, 1.19];

/** The machine is what the photo is of: this much of its height, at least. */
const LEAST = 0.5;

/** What makes the find certain: how clear the four edges are, how much of each can be seen, and how much of the change along the two sides goes the same way (the machine on one side, what stands behind it on the other). */
const CERTAIN = { clear: 34, seen: 0.8, oneWay: 0.88 };

/** The change of colour at every pixel, going across and going down. */
interface Steps {
  side: number;
  across: Float32Array;
  down: Float32Array;
}

function stepsOf(pixels: ArrayLike<number>, side: number): Steps {
  const across = new Float32Array(side * side);
  const down = new Float32Array(side * side);
  const change = (a: number, b: number) => {
    let most = 0;
    for (let c = 0; c < 3; c++) most = Math.max(most, Math.abs((pixels[a * 4 + c] ?? 0) - (pixels[b * 4 + c] ?? 0)));
    return Math.min(CLEAR, most);
  };
  for (let y = 1; y < side - 1; y++) {
    for (let x = 1; x < side - 1; x++) {
      const i = y * side + x;
      across[i] = change(i + 1, i - 1);
      down[i] = change(i + side, i - side);
    }
  }
  return { side, across, down };
}

/** The average change along any upright (or lying) line of the photo, a pixel beside it counting too. */
function averages({ side, across, down }: Steps, upright: boolean): (at: number, from: number, to: number) => number {
  const step = (at: number, along: number) => (upright ? across[along * side + at] : down[at * side + along]) ?? 0;
  const row = side + 1;
  const sums = new Float32Array(row * side);
  for (let at = 0; at < side; at++) {
    let sum = 0;
    for (let along = 0; along < side; along++) {
      sum += Math.max(step(at, along), at > 0 ? step(at - 1, along) : 0, at < side - 1 ? step(at + 1, along) : 0);
      sums[at * row + along + 1] = sum;
    }
  }
  return (at, from, to) => ((sums[at * row + to] ?? 0) - (sums[at * row + from] ?? 0)) / (to - from);
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The upright rectangle in the middle of the photo that has about the machine's shape (`unit`: its width over its height in this square reading) and the clearest edges. */
function search(steps: Steps, unit: number): Box | null {
  const { side } = steps;
  const upright = averages(steps, true);
  const lying = averages(steps, false);
  let best: Box | null = null;
  let most = 0;
  for (let bottom = Math.round(side * 0.55); bottom < side - 2; bottom += 2) {
    for (let height = Math.round(side * 0.42); height < bottom - 1; height += 2) {
      const top = bottom - height;
      const inY = Math.round(height * 0.06);
      for (const seenAs of SEEN_AS) {
        const width = Math.round(height * unit * seenAs);
        if (width < side * 0.14 || width > side - 5) continue;
        const inX = Math.round(width * 0.08);
        const last = Math.min(side - 3 - width, Math.round(side * 0.5 - width * 0.15));
        for (let left = Math.max(2, Math.round(side * 0.5 - width * 0.85)); left <= last; left += 2) {
          const right = left + width;
          const l = upright(left, top + inY, bottom - inY);
          if (l < FAINT) continue;
          const r = upright(right, top + inY, bottom - inY);
          if (r < FAINT) continue;
          const t = lying(top, left + inX, right - inX);
          const b = lying(bottom, left + inX, right - inX);
          if (Math.min(t, b) < FAINT / 2) continue;
          // Of two alike the larger one: a door has edges as clear as the machine's own.
          const large = 0.65 + (0.35 * height) / side;
          const inTheMiddle = 1 - 0.25 * Math.abs((left + right) / 2 / side - 0.5);
          const asItIs = 1 - 0.35 * Math.abs(Math.log(seenAs));
          const score = (Math.sqrt(l * r) * 1.2 + Math.sqrt(t * b)) * large * inTheMiddle * asItIs;
          if (score > most) {
            most = score;
            best = { left, right, top, bottom };
          }
        }
      }
    }
  }
  return best;
}

/** One edge of the machine: where it stands at its beginning and at its end (it may lean), how clear it is, and how much of it can be seen. */
interface Edge {
  from: number;
  to: number;
  clear: number;
  seen: number;
}

interface Edges {
  left: Edge;
  right: Edge;
  top: Edge;
  bottom: Edge;
}

const middle = (edge: Edge) => Math.round((edge.from + edge.to) / 2);
/** Where an edge stands at `q` on its way from `start` to `end`. */
const placeOf = (edge: Edge, q: number, start: number, end: number) => edge.from + ((edge.to - edge.from) * (q - start)) / (end - start);

/** The clearest line within `reach` of an edge, leaning no more than `lean`. */
function clearest(steps: Float32Array, side: number, upright: boolean, near: Edge, start: number, end: number, reach: number, lean: number): Edge {
  let pick: Edge = { ...near, clear: 0, seen: 0 };
  let most = -1;
  // The corners of a machine are round.
  const inset = (end - start) * 0.05;
  const [first, last] = [Math.ceil(start + inset), Math.floor(end - inset)];
  for (let from = near.from - reach; from <= near.from + reach; from++) {
    for (let to = Math.max(near.to - reach, from - lean); to <= Math.min(near.to + reach, from + lean); to++) {
      if (Math.min(from, to) < 1 || Math.max(from, to) > side - 2) continue;
      const line = { from, to, clear: 0, seen: 0 };
      for (let q = first; q <= last; q++) {
        const at = Math.round(placeOf(line, q, start, end));
        const step = (upright ? steps[q * side + at] : steps[at * side + q]) ?? 0;
        line.clear += step;
        if (step >= FAINT) line.seen++;
      }
      line.clear /= last - first + 1;
      line.seen /= last - first + 1;
      const score = line.clear * (0.5 + 0.5 * line.seen);
      if (score > most) {
        most = score;
        pick = line;
      }
    }
  }
  return pick;
}

/** Lays each of the four edges on its own line, and then once more between the others as they now are. */
function layEdges({ side, across, down }: Steps, start: Edges, reach: number, lean: number): Edges {
  let { left, right, top, bottom } = start;
  for (let round = 0; round < 2; round++) {
    const [t, b] = [middle(top), middle(bottom)];
    left = clearest(across, side, true, left, t, b, reach, lean);
    right = clearest(across, side, true, right, t, b, reach, lean);
    const [l, r] = [middle(left), middle(right)];
    top = clearest(down, side, false, top, l, r, reach, lean * 0.7);
    bottom = clearest(down, side, false, bottom, l, r, reach, lean * 0.7);
  }
  return { left, right, top, bottom };
}

/** How much of the change along one of the two sides goes the same way: 1, one colour on the machine's side and one on the other all along. */
function oneWay(pixels: ArrayLike<number>, side: number, edge: Edge, start: number, end: number): number {
  const sum = [0, 0, 0];
  let all = 0;
  const inset = (end - start) * 0.06;
  for (let y = Math.ceil(start + inset); y <= end - inset; y++) {
    const at = Math.round(placeOf(edge, y, start, end));
    const [before, after] = [y * side + Math.max(0, at - 2), y * side + Math.min(side - 1, at + 2)];
    const change = [0, 1, 2].map((c) => (pixels[after * 4 + c] ?? 0) - (pixels[before * 4 + c] ?? 0));
    change.forEach((v, c) => (sum[c] = (sum[c] ?? 0) + v));
    all += Math.hypot(...change);
  }
  return all > 0 ? Math.hypot(...sum) / all : 0;
}

/** Whether both sides run on past an edge: then it is not the end of the machine, but of a door or a drawer. */
function runsOn({ side, across }: Steps, { left, right, top, bottom }: Edges, below: boolean): boolean {
  const [t, b] = [middle(top), middle(bottom)];
  const far = Math.round((b - t) * 0.12);
  const [first, last] = below ? [b + 3, b + far] : [t - far, t - 3];
  if (first < 1 || last > side - 2 || last <= first) return false;
  return [left, right].every((edge) => {
    let sum = 0;
    for (let y = first; y <= last; y++) {
      const at = Math.round(placeOf(edge, y, t, b));
      sum += Math.max(across[y * side + at - 1] ?? 0, across[y * side + at] ?? 0, across[y * side + at + 1] ?? 0);
    }
    return sum / (last - first + 1) > edge.clear * 0.7;
  });
}

/** Where two edges meet, in parts of the photo: an upright one from `top` to `bottom`, a lying one from `left` to `right`. */
function corner(upright: Edge, lying: Edge, edges: Edges, side: number): Point {
  const [l, r, t, b] = [middle(edges.left), middle(edges.right), middle(edges.top), middle(edges.bottom)];
  let x = (upright.from + upright.to) / 2;
  let y = 0;
  for (let i = 0; i < 4; i++) {
    y = placeOf(lying, x, l, r);
    x = placeOf(upright, y, t, b);
  }
  return [(x + 0.5) / side, (y + 0.5) / side];
}

const straight = (at: number): Edge => ({ from: at, to: at, clear: 0, seen: 0 });

/** The front of a machine whose shape is `shape` in a photo whose shape is `photo` (both width over height); null where it is not certain. */
export function findFront(read: ReadPhoto, photo: number, shape: number): Front | null {
  const pixels = read(SEARCH);
  if (!pixels) return null;
  const steps = stepsOf(pixels, SEARCH);
  const box = search(steps, shape / photo);
  if (!box) return null;
  const rough = layEdges(steps, { left: straight(box.left), right: straight(box.right), top: straight(box.top), bottom: straight(box.bottom) }, 5, 6);
  const all = [rough.left, rough.right, rough.top, rough.bottom];
  const [t, b] = [middle(rough.top), middle(rough.bottom)];
  const certain =
    b - t >= SEARCH * LEAST &&
    all.reduce((sum, edge) => sum + edge.clear, 0) / all.length >= CERTAIN.clear &&
    all.every((edge) => edge.seen >= CERTAIN.seen) &&
    [rough.left, rough.right].every((edge) => oneWay(pixels, SEARCH, edge, t, b) >= CERTAIN.oneWay) &&
    !runsOn(steps, rough, true) &&
    !runsOn(steps, rough, false);
  if (!certain) return null;
  // Once more, three times as fine: a hair of the wall beside a machine that stands as high as the screen would show.
  const fine = read(EDGES);
  if (!fine) return null;
  const times = EDGES / SEARCH;
  const finer = (edge: Edge): Edge => ({ ...edge, from: Math.round((edge.from + 0.5) * times - 0.5), to: Math.round((edge.to + 0.5) * times - 0.5) });
  const edges = layEdges(stepsOf(fine, EDGES), { left: finer(rough.left), right: finer(rough.right), top: finer(rough.top), bottom: finer(rough.bottom) }, 3, 6 * times);
  return [corner(edges.left, edges.top, edges, EDGES), corner(edges.right, edges.top, edges, EDGES), corner(edges.right, edges.bottom, edges, EDGES), corner(edges.left, edges.bottom, edges, EDGES)];
}

/** What the lid leaves free at an upper corner of the front, in parts of the front's width and height. */
export type Shoulder = readonly [across: number, down: number];

/** How far in and how far down a shoulder reaches, at least and at most. */
const LID = { across: [0.03, 0.24], down: [0.03, 0.2] } as const;
/** How much what lies on the two sides of a shoulder's line differs, at least, how much of that goes the same way, and how many times as clear it is as the front's own side beside it. */
const SHOULDER = { clear: 16, oneWay: 0.85, times: 8 };

/** The lid of a machine seen from above runs together to the back, so the room
 *  behind it looks into the two upper corners of its front. This finds the line
 *  that parts the room from the lid at each corner: there the front's own side
 *  has the room on both its sides and is no line at all. Where only one of the
 *  two can be told, the other is taken to be like it. */
export function findShoulders(read: ReadPhoto, [topLeft, topRight, bottomRight, bottomLeft]: Front): readonly [left: Shoulder, right: Shoulder] {
  const none = [0, 0] as const;
  const pixels = read(EDGES);
  if (!pixels) return [none, none];
  const width = (topRight[0] - topLeft[0]) * EDGES;
  const sides = ([[topLeft, bottomLeft, 1], [topRight, bottomRight, -1]] as const).map(([top, bottom, inward]) => {
    const height = (bottom[1] - top[1]) * EDGES;
    const lean = (bottom[0] - top[0]) / (bottom[1] - top[1]);
    /** How clearly the line from `inside` the corner to the side `under` it parts two colours. */
    const parts = (inside: number, under: number) => {
      const [dx, dy] = [lean * under - inward * inside, under];
      const long = Math.hypot(dx, dy);
      // A pixel and a bit to either side of it: the room's side first.
      const [nx, ny] = [((-inward * dy) / long) * 1.3, ((inward * dx) / long) * 1.3];
      const sum = [0, 0, 0];
      let [all, points] = [0, 0];
      // The edge at the back of the lid begins at the same point.
      for (let i = Math.ceil(long * 0.25); i < long - 2; i++) {
        const [x, y] = [top[0] * EDGES + inward * inside + (dx * i) / long, top[1] * EDGES + (dy * i) / long];
        const at = (sx: number, sy: number) => (Math.floor(y + sy) * EDGES + Math.floor(x + sx)) * 4;
        const [room, lid] = [at(nx, ny), at(-nx, -ny)];
        let step = 0;
        for (let c = 0; c < 3; c++) {
          const change = (pixels[room + c] ?? 0) - (pixels[lid + c] ?? 0);
          sum[c] = (sum[c] ?? 0) + change;
          step += change * change;
        }
        all += Math.sqrt(step);
        points++;
      }
      const same = Math.hypot(...sum);
      return { clear: points ? same / points : 0, oneWay: all ? same / all : 0, long };
    };
    let found: Shoulder | null = null;
    let most = 0;
    for (let under = Math.ceil(height * LID.down[0]); under <= height * LID.down[1]; under++) {
      const own = parts(0, under).clear;
      for (let inside = Math.ceil(width * LID.across[0]); inside <= width * LID.across[1]; inside++) {
        const line = parts(inside, under);
        if (line.oneWay < SHOULDER.oneWay || line.clear < Math.max(SHOULDER.clear, SHOULDER.times * own)) continue;
        const score = (line.clear - own) * Math.sqrt(line.long);
        if (score > most) {
          most = score;
          found = [inside / width, under / height];
        }
      }
    }
    return { found, own: (like: Shoulder) => parts(0, like[1] * height).clear };
  });
  const [left, right] = sides as [(typeof sides)[number], (typeof sides)[number]];
  const other = (own: typeof left, across: typeof left) => own.found ?? (across.found && own.own(across.found) < SHOULDER.clear ? across.found : none);
  return [other(left, right), other(right, left)];
}
